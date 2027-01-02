// Mind map view for Priority contacts: you in the centre, industries as branches,
// people as leads. Hovering or focusing a person shows a summary window; clicking
// a person expands it into a detail card. Pure layout and markup live here so they
// can be tested without a browser; app.mjs owns state and click handling.

export const mapSize = {width: 1000, height: 660};

const unknownIndustry = 'Other industries';

// Where the person has dragged the map to. Kept between re-renders (folding a
// branch, searching, expanding a card) and reset by Recenter or Replay intro.
export const mapView = {depth:true, zoom:1};
export const mapPan = {x: 0, y: 0};

// Changes the person makes to the map itself, for this session only: industries they
// dragged somewhere else (map units) and industries they dropped in the trash. Nothing
// here touches saved contacts; Replay / Reset clears it.
export const mapEdits = {positions: new Map(), removed: new Set(), people: new Map()};

export function resetMapEdits() {
  mapEdits.positions.clear();
  mapEdits.removed.clear();
  mapEdits.people.clear();
  mapPan.x = 0;
  mapPan.y = 0;
  mapView.zoom = 1;
}

export function industryOf(person) {
  return String(person.industry || '').trim() || unknownIndustry;
}

export function personLocation(person) {
  return [person.city, person.state].filter(Boolean).join(', ');
}

// The map opens with industries only. An industry shows its people once the person opens it,
// or while a search or Saved only matches someone inside it (unless they fold it again).
export function foldedIndustries(people, {opened = new Set(), closed = new Set(), matches = null} = {}) {
  const folded = new Set(people.map(industryOf));
  for (const industry of opened) folded.delete(industry);
  if (matches) for (const person of people) if (matches.has(person.id) && !closed.has(industryOf(person))) folded.delete(industryOf(person));
  return folded;
}

// Groups people by industry in first-seen order, so the map follows the
// same ranking the card view uses.
export function groupByIndustry(people) {
  const groups = new Map();
  for (const person of people) {
    const industry = industryOf(person);
    if (!groups.has(industry)) groups.set(industry, []);
    groups.get(industry).push(person);
  }
  return [...groups].map(([industry, members]) => ({industry, people: members}));
}

// Radial layout in a fixed coordinate space (mapSize). Branches sit on an
// ellipse around the centre; each branch's people fan outward along the
// branch's angle so lines never cross.
export function mapLayout(people, {width = mapSize.width, height = mapSize.height} = {}) {
  const center = {x: width / 2, y: height / 2};
  const groups = groupByIndustry(people);
  const branchRadius = {x: width * 0.25, y: height * 0.27};
  const leafRadius = {x: width * 0.16, y: height * 0.2};
  const branches = groups.map((group, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(groups.length, 1);
    const x = center.x + Math.cos(angle) * branchRadius.x;
    const y = center.y + Math.sin(angle) * branchRadius.y;
    const count = group.people.length;
    // People on one branch sit side by side across the branch direction. Name pills
    // are wide and short, so siblings need more room horizontally than vertically.
    const perp = {x: -Math.sin(angle), y: Math.cos(angle)};
    const gap = Math.abs(perp.x) * 190 + Math.abs(perp.y) * 64;
    // A branch shows only as many people as fit beside each other without overlapping.
    // Branches pointing straight up or down have room for a second, inner row. The rest
    // are counted on the branch label and stay available in the card view.
    const perRow = Math.max(1, Math.floor((Math.abs(perp.x) * 420 + Math.abs(perp.y) * 300) / gap));
    const rows = Math.abs(Math.sin(angle)) > 0.9 ? 2 : 1;
    const shown = group.people.slice(0, perRow * rows);
    const leaves = shown.map((person, i) => {
      const row = Math.floor(i / perRow), inRow = Math.min(perRow, shown.length - row * perRow);
      const offset = (i - row * perRow - (inRow - 1) / 2) * gap, reach = 1 - row * 0.42;
      return {
        person,
        x: clamp(x + Math.cos(angle) * leafRadius.x * reach + perp.x * offset, 90, width - 90),
        y: clamp(y + Math.sin(angle) * leafRadius.y * reach + perp.y * offset, 36, height - 36),
      };
    });
    const moved = mapEdits.positions.get(group.industry);
    if (moved) for (const leaf of leaves) { leaf.x += moved.x - x; leaf.y += moved.y - y; }
    // People dragged on their own, or pushed aside by another node, keep that spot.
    for (const leaf of leaves) { const spot = mapEdits.people.get(leaf.person.id); if (!spot) continue;
      // If the industry moved while it was folded, its people move by the same amount.
      leaf.x = spot.x + (spot.branch ? (moved?.x ?? x) - spot.branch.x : 0);
      leaf.y = spot.y + (spot.branch ? (moved?.y ?? y) - spot.branch.y : 0); }
    return {industry: group.industry, angle, x: moved?.x ?? x, y: moved?.y ?? y, leaves, total: count, more: count - shown.length};
  });
  return {width, height, center, branches};
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const pct = (value, total) => `${((value / total) * 100).toFixed(3)}%`;

export function curve(from, to) {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  // Bow each link slightly so the map reads as branches, not spokes.
  const dx = to.x - from.x, dy = to.y - from.y;
  const bow = 0.12;
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)} Q${(mx - dy * bow).toFixed(1)} ${(my + dx * bow).toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

// helpers: {esc, safeUrl, avatar, companyLogo, saveButton, icon}
export function renderNetworkMap({people, profile, leads = {}, expandedId = null, collapsed = new Set(), visibleIds = null, helpers}) {
  const {esc} = helpers;
  const layout = mapLayout(people);
  const {width, height, center} = layout;
  const lines = [];
  const nodes = [];
  const you = profile?.initials || String(profile?.name || 'You').split(' ').map(part => part[0]).slice(0, 2).join('');
  const fullName = String(profile?.name || '').trim();
  // The startup sequence plays when the map first appears (switching to Mind map or
  // opening Network with it selected), not when it re-renders for a fold, search or card.
  const intro = typeof document !== 'undefined' && !document.getElementById('contactMap');
  const hissy = typeof document !== 'undefined' && document.documentElement?.dataset?.hsTheme === 'hissy';
  if (intro || !hissy) {
    if (intro) mapPan.x = mapPan.y = 0;
    mapView.zoom = 1;
  }
  let floatingCard = '';
  nodes.push(`<div class="netmap-node netmap-you" style="left:${pct(center.x, width)};top:${pct(center.y, height)}">
    <span class="netmap-you-badge" aria-hidden="true">${esc(you)}</span><span class="netmap-you-label">${fullName ? `<span class="netmap-you-name">${esc(fullName)}</span>` : ''}You</span></div>`);

  const shown = layout.branches.filter(branch => !mapEdits.removed.has(branch.industry));
  for (const branch of shown) {
    const isCollapsed = collapsed.has(branch.industry);
    const branchId = `netmap-branch-${slug(branch.industry)}`;
    lines.push(`<path class="netmap-link netmap-link-branch" data-link-branch="${esc(branch.industry)}" d="${curve(center, branch)}"/>`);
    nodes.push(`<button type="button" class="netmap-node netmap-branch${isCollapsed ? ' is-collapsed' : ''}" data-action="map-branch" data-industry="${esc(branch.industry)}"
      data-x="${branch.x.toFixed(1)}" data-y="${branch.y.toFixed(1)}" aria-keyshortcuts="Delete"
      aria-expanded="${!isCollapsed}" aria-controls="${branchId}" style="left:${pct(branch.x, width)};top:${pct(branch.y, height)}">
      <span>${esc(branch.industry)}</span><small>${branch.total} ${branch.total === 1 ? 'lead' : 'leads'}${branch.more && !isCollapsed ? ` · ${branch.leaves.length} shown` : ''}</small></button>`);
    const leafMarkup = [];
    for (const leaf of branch.leaves) {
      if (isCollapsed) continue;
      const {person} = leaf;
      const hidden = visibleIds && !visibleIds.has(person.id);
      lines.push(`<path class="netmap-link${hidden ? ' is-dimmed' : ''}" data-link-for="${esc(person.id)}" d="${curve(branch, leaf)}"/>`);
      const expanded = expandedId === person.id;
      if (expanded && hissy) floatingCard = expandedCard(person, {side:'fixed', vertical:'floating', helpers});
      leafMarkup.push(personNode(leaf, {width, height, leads, expanded, floating:hissy, dimmed: hidden, helpers}));
    }
    nodes.push(`<div class="netmap-leaves" id="${branchId}" role="group" aria-label="${esc(branch.industry)} leads">${leafMarkup.join('')}</div>`);
  }

  const title = introTitle(fullName || 'Your network', you, esc);
  return `<section class="netmap" id="contactMap" aria-label="Network mind map">
    <p class="netmap-help">${hissy ? 'Scroll or pinch to zoom. Drag an industry or contact to move it. Your profile stays in the centre.' : 'Click an industry to open its leads, and again to fold them away. Hover or tab to a person for a summary, or click them for their lead card. Drag an industry to move it, or into the trash to hide it. Drag the background to move around.'}</p>
    <div class="netmap-canvas"${hissy ? ' tabindex="0" aria-label="Network map. Use plus and minus to zoom and Home to reset."' : ''}${intro ? ' data-intro="pending"' : ''}>
      <div class="netmap-stage" style="${hissy ? `--profile-scale:${1/mapView.zoom};` : ''}transform:translate(${mapPan.x}px,${mapPan.y}px) scale(${mapView.zoom})">
        <svg class="netmap-lines" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>
        ${nodes.join('')}
      </div>
      ${shown.length ? '' : '<p class="netmap-empty">Every industry is in the trash. Use Replay / Reset to bring them back.</p>'}
      ${intro ? title : ''}
      <div class="netmap-trash" aria-hidden="true">${trashIcon}</div>
      <p class="visually-hidden" id="netmapStatus" role="status"></p>
      <div class="netmap-controls">
        <button type="button" class="netmap-control netmap-depth" aria-pressed="${mapView.depth}" aria-label="3D tilt" title="Move your mouse to tilt the view. Click to toggle depth.">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 10 5v10l-10 5L2 17V7zM2 7l10 5 10-5m-10 5v10"/></svg>3D
        </button>
        <button type="button" class="netmap-control" data-action="map-recenter" title="Move the map back to the centre">Recenter</button>
        <button type="button" class="netmap-control" data-action="map-replay" title="Restore removed industries, reset positions and replay the intro">${'\u21bb'} Replay / Reset</button>
      </div>
      ${hissy ? `<div class="netmap-zoom" role="group" aria-label="Map zoom">
        <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
        <button type="button" data-zoom="reset" aria-label="Reset zoom" title="Reset zoom">${Math.round(mapView.zoom*100)}%</button>
        <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
      </div>${floatingCard}` : ''}
      <div class="netmap-tip" id="netmapTip" role="tooltip" hidden></div>
    </div>
  </section>`;
}

// The startup title: the profile name, built so that every letter after the first
// of each word can fold away, leaving only the initials for the centre node.
export function introTitle(name, initials, esc) {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  const letters = words.map(word => `<span class="netmap-title-word"><b>${esc(word[0])}</b><i>${esc(word.slice(1))}</i></span>`).join('');
  return `<div class="netmap-title" aria-hidden="true" data-initials="${esc(initials)}">
    <small>Your network</small><span class="netmap-title-name">${letters}</span></div>`;
}

// Trash can with a separate lid so it can open while a node hovers over it.
const trashIcon = `<svg viewBox="0 0 48 48" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <g class="netmap-trash-lid"><path d="M9 13h30"/><path d="M19 13V9.5A2.5 2.5 0 0 1 21.5 7h5A2.5 2.5 0 0 1 29 9.5V13"/></g>
  <path d="M12 17l2.2 21.2A3 3 0 0 0 17.2 41h13.6a3 3 0 0 0 3-2.8L36 17"/><path d="M20.5 23v11M27.5 23v11"/></svg>`;

function personNode({person, x, y}, {width, height, leads, expanded, floating, dimmed, helpers}) {
  const {esc, avatar} = helpers;
  const saved = Boolean(leads[person.id]);
  const side = x > width / 2 ? 'left' : 'right';
  const vertical = y > height * 0.62 ? 'up' : y < height * 0.3 ? 'down' : 'middle';
  return `<div class="netmap-person-wrap${expanded ? ' is-expanded' : ''}${dimmed ? ' is-dimmed' : ''}" data-person-id="${esc(person.id)}"
      data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" style="left:${pct(x, width)};top:${pct(y, height)}">
    <button type="button" class="netmap-node netmap-person${saved ? ' is-saved' : ''}${person.own ? ' is-own' : ''}" data-action="map-person" data-id="${esc(person.id)}"
      aria-expanded="${expanded}" aria-controls="netmap-card-${esc(person.id)}" ${dimmed ? 'aria-hidden="true" tabindex="-1"' : ''}>
      ${avatar(person)}<span class="netmap-person-name">${esc(person.name)}</span>
      ${saved ? '<span class="netmap-saved-dot" aria-label="Saved lead"></span>' : ''}
    </button>
    ${expanded && !floating ? expandedCard(person, {side, vertical, helpers}) : ''}
  </div>`;
}

function expandedCard(person, {side, vertical, helpers}) {
  const {esc, safeUrl, companyLogo, saveButton, icon} = helpers;
  const url = safeUrl(person.sourceUrl || person.url);
  const linkedin = url.startsWith('https://www.linkedin.com/in/')
    ? `<a class="btn linkedin-button" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="View ${esc(person.name)} on LinkedIn">LinkedIn ${icon('arrow')}</a>`
    : '';
  return `<article class="netmap-card netmap-card-${side} netmap-card-${vertical}" id="netmap-card-${esc(person.id)}" aria-label="${esc(person.name)} lead details">
    <div class="netmap-card-top">${companyLogo(person.company)}${saveButton(person.id, 'person')}
      <button type="button" class="netmap-close" data-action="map-person" data-id="${esc(person.id)}" aria-label="Collapse ${esc(person.name)}">×</button></div>
    <h3>${esc(person.name)}</h3>
    <p class="netmap-card-role">${esc(person.title)}<br><strong>${esc(person.company)}</strong></p>
    <p class="netmap-card-meta">${icon('pin')} ${esc(personLocation(person))} · ${esc(industryOf(person))}</p>
    ${person.focus ? `<p class="netmap-card-focus"><span class="pill muted">${esc(person.focus)}</span></p>` : ''}
    <p class="netmap-card-note">${person.own ? `${esc(person.met || 'Your contact')} · Added by you` : `${esc(person.relationship || 'Connection not established')} · Hiring link unconfirmed`}</p>
    <div class="netmap-card-actions"><button type="button" class="btn" data-action="person" data-id="${esc(person.id)}">${person.own ? 'Open contact' : 'Plan a conversation'}</button>${linkedin}</div>
  </article>`;
}

// The hover window: exactly the six fields, LinkedIn shown as a URL.
export function tipMarkup(person, {esc, safeUrl}) {
  const url = safeUrl(person.sourceUrl || person.url);
  const rows = [
    ['Name', esc(person.name)],
    ['Position / Title', esc(person.title)],
    ['Industry', esc(industryOf(person))],
    ['Company', esc(person.company)],
    ['Location', esc(personLocation(person))],
    [person.directory?'Source':'LinkedIn', url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url.replace(/^https:\/\/(www\.)?/, ''))}</a>` : 'Not listed'],
  ];
  return `<dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Delegated hover / focus handling for the summary window. Installed once.
// The window stays open while the pointer moves onto it, so the LinkedIn
// link can be clicked; Escape closes it.
export function installNetworkMapTips({document: doc, findPerson, helpers}) {
  let hideTimer = 0;
  let current = null;
  const tip = () => doc.getElementById('netmapTip');
  const show = (node) => {
    const id = node.dataset.id;
    const person = findPerson(id);
    const box = tip();
    if (!person || !box) return;
    clearTimeout(hideTimer);
    if (current !== node) current?.removeAttribute('aria-describedby');
    current = node;
    box.innerHTML = tipMarkup(person, helpers);
    box.hidden = false;
    node.setAttribute('aria-describedby', 'netmapTip');
    const canvas = box.parentElement.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    const tipRect = box.getBoundingClientRect();
    const rightSide = rect.left + rect.width / 2 < canvas.left + canvas.width / 2;
    let left = rightSide ? rect.right - canvas.left + 12 : rect.left - canvas.left - tipRect.width - 12;
    left = Math.max(8, Math.min(left, canvas.width - tipRect.width - 8));
    let top = rect.top - canvas.top + rect.height / 2 - tipRect.height / 2;
    top = Math.max(8, Math.min(top, canvas.height - tipRect.height - 8));
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  };
  const hide = (delay = 160) => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      const box = tip();
      if (box) box.hidden = true;
      current?.removeAttribute('aria-describedby');
      current = null;
    }, delay);
  };
  const personNode = target => target?.closest?.('.netmap-person:not([tabindex="-1"])');
  doc.addEventListener('mouseover', e => {
    const node = personNode(e.target);
    if (node) return show(node);
    if (e.target.closest?.('#netmapTip')) return clearTimeout(hideTimer);
  });
  doc.addEventListener('mouseout', e => {
    const leaving = personNode(e.target) || e.target.closest?.('#netmapTip');
    const entering = e.relatedTarget && (personNode(e.relatedTarget) || e.relatedTarget.closest?.('#netmapTip'));
    if (leaving && !entering) hide();
  });
  doc.addEventListener('focusin', e => {
    const node = personNode(e.target);
    if (node) show(node); else if (!e.target.closest?.('#netmapTip')) hide(0);
  });
  doc.addEventListener('keydown', e => {
    if (e.key === 'Escape' && current && !tip()?.hidden) { hide(0); }
  });
}
