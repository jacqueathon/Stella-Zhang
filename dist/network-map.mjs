// Mind map view for Priority contacts: you in the centre, industries as branches,
// people as leads. Hovering or focusing a person shows a summary window; clicking
// a person expands it into a detail card. Pure layout and markup live here so they
// can be tested without a browser; app.mjs owns state and click handling.

export const mapSize = {width: 1000, height: 660};

const unknownIndustry = 'Other industries';

export function industryOf(person) {
  return String(person.industry || '').trim() || unknownIndustry;
}

export function personLocation(person) {
  return [person.city, person.state].filter(Boolean).join(', ');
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
    const leaves = group.people.map((person, i) => {
      const offset = (i - (count - 1) / 2) * gap;
      return {
        person,
        x: clamp(x + Math.cos(angle) * leafRadius.x + perp.x * offset, 90, width - 90),
        y: clamp(y + Math.sin(angle) * leafRadius.y + perp.y * offset, 36, height - 36),
      };
    });
    return {industry: group.industry, angle, x, y, leaves};
  });
  return {width, height, center, branches};
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const pct = (value, total) => `${((value / total) * 100).toFixed(3)}%`;

function curve(from, to) {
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
  nodes.push(`<div class="netmap-node netmap-you" style="left:${pct(center.x, width)};top:${pct(center.y, height)}">
    <span class="netmap-you-badge" aria-hidden="true">${esc(you)}</span><span class="netmap-you-label">You</span></div>`);

  for (const branch of layout.branches) {
    const isCollapsed = collapsed.has(branch.industry);
    const branchId = `netmap-branch-${slug(branch.industry)}`;
    lines.push(`<path class="netmap-link netmap-link-branch" d="${curve(center, branch)}"/>`);
    nodes.push(`<button type="button" class="netmap-node netmap-branch${isCollapsed ? ' is-collapsed' : ''}" data-action="map-branch" data-industry="${esc(branch.industry)}"
      aria-expanded="${!isCollapsed}" aria-controls="${branchId}" style="left:${pct(branch.x, width)};top:${pct(branch.y, height)}">
      <span>${esc(branch.industry)}</span><small>${branch.leaves.length} ${branch.leaves.length === 1 ? 'lead' : 'leads'}</small></button>`);
    const leafMarkup = [];
    for (const leaf of branch.leaves) {
      if (isCollapsed) continue;
      const {person} = leaf;
      const hidden = visibleIds && !visibleIds.has(person.id);
      lines.push(`<path class="netmap-link${hidden ? ' is-dimmed' : ''}" data-link-for="${esc(person.id)}" d="${curve(branch, leaf)}"/>`);
      leafMarkup.push(personNode(leaf, {width, height, leads, expanded: expandedId === person.id, dimmed: hidden, helpers}));
    }
    nodes.push(`<div class="netmap-leaves" id="${branchId}" role="group" aria-label="${esc(branch.industry)} leads">${leafMarkup.join('')}</div>`);
  }

  return `<section class="netmap" id="contactMap" aria-label="Network mind map">
    <p class="netmap-help">Hover or tab to a person for a summary. Click a person to expand their lead card, or an industry to fold its branch.</p>
    <div class="netmap-canvas">
      <svg class="netmap-lines" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>
      ${nodes.join('')}
      <div class="netmap-tip" id="netmapTip" role="tooltip" hidden></div>
    </div>
  </section>`;
}

function personNode({person, x, y}, {width, height, leads, expanded, dimmed, helpers}) {
  const {esc, avatar} = helpers;
  const saved = Boolean(leads[person.id]);
  const side = x > width / 2 ? 'left' : 'right';
  const vertical = y > height * 0.62 ? 'up' : y < height * 0.3 ? 'down' : 'middle';
  return `<div class="netmap-person-wrap${expanded ? ' is-expanded' : ''}${dimmed ? ' is-dimmed' : ''}" data-person-id="${esc(person.id)}"
      style="left:${pct(x, width)};top:${pct(y, height)}">
    <button type="button" class="netmap-node netmap-person${saved ? ' is-saved' : ''}" data-action="map-person" data-id="${esc(person.id)}"
      aria-expanded="${expanded}" aria-controls="netmap-card-${esc(person.id)}" ${dimmed ? 'aria-hidden="true" tabindex="-1"' : ''}>
      ${avatar(person)}<span class="netmap-person-name">${esc(person.name)}</span>
      ${saved ? '<span class="netmap-saved-dot" aria-label="Saved lead"></span>' : ''}
    </button>
    ${expanded ? expandedCard(person, {side, vertical, helpers}) : ''}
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
    <p class="netmap-card-note">${esc(person.relationship || 'Connection not established')} · Hiring link unconfirmed</p>
    <div class="netmap-card-actions"><button type="button" class="btn" data-action="person" data-id="${esc(person.id)}">Plan a conversation</button>${linkedin}</div>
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
    ['LinkedIn', url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url.replace(/^https:\/\/(www\.)?/, ''))}</a>` : 'Not listed'],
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
