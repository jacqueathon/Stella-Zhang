// Markup for the network maps inside Social Capital. app.mjs owns state and click handling.
import {escapeHtml as esc, safeUrl} from './core.mjs';
import {monthsAgo} from './social-capital.mjs';
import {lenses, buildLens, lensLayout, coverage, hasCompany, hasTitle, detailKey, targetGaps, exportChangeDate} from './network-lenses.mjs';

// The stylesheet is added on first use so both entry pages pick it up without editing them.
export function ensureLensStyles(doc = globalThis.document) {
  if (!doc?.head || doc.getElementById('network-lenses-style')) return;
  const link = doc.createElement('link');
  link.id = 'network-lenses-style';
  link.rel = 'stylesheet';
  link.href = '/network-lenses.css';
  doc.head.append(link);
}

const TIER = {Strong: 'strong', Good: 'good', Thin: 'thin', Cold: 'cold'};
const pct = (value, total) => `${(value / total * 100).toFixed(2)}%`;
const initials = name => name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
const since = (person, now) => !person.date ? '' : monthsAgo(person.date, now) < 12 ? 'Connected this year' : `Connected ${person.date.getFullYear()}`;
export const exportChangeNote = `From ${new Date(`${exportChangeDate}T12:00:00`).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'})} LinkedIn’s export lists only each connection’s name, profile link and the date you connected. Company and job title are no longer included.`;

function personRow(person, now) {
  const url = safeUrl(person.url);
  const profile = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\//.test(url) ? `<a class="lens-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(person.name)} on LinkedIn">Profile ↗</a>` : '';
  const known = hasCompany(person) || hasTitle(person);
  const role = known ? [hasTitle(person) ? person.title : '', hasCompany(person) ? person.company : ''].filter(Boolean).join(' · ') : 'Company and job title not added';
  return `<li class="lens-person"><span class="avatar cap-avatar" aria-hidden="true">${esc(initials(person.name))}</span>
    <div class="info"><strong>${esc(person.name)}</strong><p class="cap-sub">${esc(role)}${since(person, now) ? ` · ${esc(since(person, now))}` : ''}</p></div>
    ${profile}<button type="button" class="text-button" data-action="lens-edit" data-key="${esc(detailKey(person))}" aria-label="${known ? 'Edit' : 'Add'} details for ${esc(person.name)}">${known ? 'Edit' : 'Add details'}</button></li>`;
}

function detail(view, ui, now) {
  const group = view.groups.find(item => item.key === ui.group);
  if (!group) return `<div class="empty lens-empty"><p>${esc(view.insight)}</p><p class="cap-sub">Select a bubble to see who is in it.</p></div>`;
  const most = Math.max(1, ...group.breakdown.map(row => row.count));
  const limit = 40;
  return `<div class="section-heading"><div><p class="eyebrow">${esc(view.lens.label.toUpperCase())}</p><h3 class="lens-group-title" tabindex="-1" id="lensGroupTitle">${esc(group.name)}</h3></div>
      ${group.unknown ? '' : `<span class="pill cap-tier ${TIER[group.access.tier]}">${esc(group.access.tier)} reach · ${group.access.score}</span>`}</div>
    <p class="cap-sub">${group.count} ${group.count === 1 ? 'person' : 'people'}${group.access.hiring ? ` · ${group.access.hiring} in hiring roles` : ''}${group.access.recent ? ` · ${group.access.recent} connected in the last two years` : ''}</p>
    ${group.advice ? `<p class="lens-advice">${esc(group.advice)}</p>` : ''}
    ${group.breakdown.length > 1 ? `<div class="lens-breakdown" aria-label="Breakdown by ${esc(view.breakdownBy)}"><p class="eyebrow">BY ${esc(view.breakdownBy.toUpperCase())}</p>${group.breakdown.map(row =>
      `<div class="lens-bar"><span>${esc(row.name)}</span><i style="width:${Math.round(100 * row.count / most)}%"></i><b>${row.count}</b></div>`).join('')}</div>` : ''}
    <ul class="lens-people">${group.people.slice(0, limit).map(person => personRow(person, now)).join('')}</ul>
    ${group.count > limit ? `<p class="cap-sub">and ${group.count - limit} more. Use the search box to narrow this group.</p>` : ''}`;
}

function map(view, ui) {
  if (!view.groups.length) return '<div class="empty lens-empty"><p>No connections match these filters.</p></div>';
  const layout = lensLayout(view.groups), {width, height, center} = layout;
  return `<div class="lens-canvas"><svg class="lens-lines" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${layout.nodes.map(node =>
      `<line x1="${center.x}" y1="${center.y}" x2="${node.x.toFixed(1)}" y2="${node.y.toFixed(1)}"/>`).join('')}</svg>
    <div class="lens-you" style="left:50%;top:50%" aria-hidden="true">You</div>
    <div class="lens-nodes" role="list">${layout.nodes.map(({group, size, x, y}) =>
      `<button type="button" role="listitem" class="lens-node cap-bubble ${group.unknown ? 'unknown' : TIER[group.access.tier]}${ui.group === group.key ? ' active' : ''}" data-action="lens-group" data-key="${esc(group.key)}"
        aria-pressed="${ui.group === group.key}" aria-label="${esc(group.name)}: ${group.count} ${group.count === 1 ? 'person' : 'people'}" title="${esc(group.name)}" style="left:${pct(x, width)};top:${pct(y, height)};--size:${size}px"><b>${group.count}</b><span>${esc(group.name)}</span></button>`).join('')}</div></div>`;
}

// net: the Social Capital network. ui: {lens, group, query, hiring, recent}.
export function lensSection(net, ui, rankedJobs = []) {
  const view = buildLens(net, ui.lens, ui);
  const known = coverage(net.people);
  const needs = view.lens.needs, have = needs === 'company' ? known.company : needs === 'title' ? known.title : known.total;
  // A banner only when a meaningful share is missing; a few unknowns show as their own bubble.
  const thin = needs && have < known.total * 0.9;
  const gaps = targetGaps(net, rankedJobs);
  const toggle = (flag, label) => `<button type="button" class="btn outline small lens-toggle${ui[flag] ? ' is-on' : ''}" data-action="lens-toggle" data-flag="${flag}" aria-pressed="${Boolean(ui[flag])}">${label}</button>`;
  return `<section class="cap-section lens-section" id="networkLenses" aria-labelledby="lensHeading">
    <div class="section-heading"><div><p class="eyebrow">NETWORK MAPS</p><h2 id="lensHeading">${esc(view.lens.title)}</h2></div>
      <div class="lens-details-actions"><button type="button" class="btn outline small" data-action="lens-paste">Paste a list of details</button></div></div>
    <div class="tabs lens-tabs" role="group" aria-label="Sort connections by">${lenses.map(lens =>
      `<button type="button" data-action="lens" data-lens="${lens.id}" aria-pressed="${lens.id === view.lens.id}" class="${lens.id === view.lens.id ? 'active' : ''}">${esc(lens.label)}</button>`).join('')}</div>
    <div class="filter-bar lens-filters"><label class="search-wrap"><input id="lensSearch" type="search" value="${esc(ui.query)}" placeholder="Search names, companies or titles" aria-label="Search connections" aria-controls="lensBody"></label>
      ${toggle('hiring', 'In hiring roles')}${toggle('recent', 'Connected in last 2 years')}</div>
    ${thin ? `<div class="notice amber lens-coverage"><span>${known.bare ? `${esc(exportChangeNote)} ` : ''}This map needs each person’s ${needs === 'company' ? 'company' : 'job title'}, which is known for <strong>${have} of ${known.total}</strong> connections. Use <strong>Add details</strong> beside a name, or paste a list.${known.bare ? ' If you have an export from before the change, add that file too and the two are combined.' : ''}</span></div>` : ''}
    <div id="lensBody">${lensBody(view, ui, net.now)}</div>
    ${gaps.length ? `<p class="cap-sub lens-gaps">No connections yet at ${esc(gaps.join(', '))}, which appear in your top job matches. An event or a priority contact is a way in.</p>` : ''}
  </section>`;
}

// The part that changes while typing in the search box, so the box keeps focus.
export function lensBody(view, ui, now) {
  return `<p class="cap-sub lens-count" role="status">${view.shown === view.total ? `${view.total} connections` : `${view.shown} of ${view.total} connections match`} in ${view.groups.length} ${view.groups.length === 1 ? 'group' : 'groups'}. ${esc(view.insight)}</p>
    <div class="below lens-layout"><div class="panel lens-map">${map(view, ui)}<p class="cap-legend"><span class="pill cap-tier strong">Strong</span><span class="pill cap-tier good">Good</span><span class="pill cap-tier thin">Thin</span><span class="pill cap-tier cold">Cold</span> Size shows how many people. Colour shows how reachable the group is, from seniority and how recently you connected.</p></div>
    <div class="panel lens-detail">${detail(view, ui, now)}</div></div>`;
}

export function detailsForm(person) {
  return `<form id="lensDetailsForm" data-key="${esc(detailKey(person))}"><p><strong>${esc(person.name)}</strong></p>
    <p class="facts">Check their LinkedIn profile and enter what it says now. Saved in this browser so the maps can place them.</p>
    <label>Company<input name="company" maxlength="90" value="${esc(hasCompany(person) ? person.company : '')}" autocomplete="off"></label>
    <label>Job title<input name="title" maxlength="90" value="${esc(hasTitle(person) ? person.title : '')}" autocomplete="off"></label>
    <div class="form-actions"><button type="button" class="btn outline" data-action="close">Cancel</button><button class="btn">Save details</button></div></form>`;
}

export const pasteDetailsForm = (text = '', report = '') => `<form id="lensPasteForm"><p>Paste one person per line: <strong>name, company, job title</strong>. Rows copied from a spreadsheet work too. Names must match your connections list.</p>
  ${report ? `<p class="notice amber" role="status"><span>${esc(report)}</span></p>` : ''}
  <label class="facts" for="lensPasteText">Details</label>
  <textarea id="lensPasteText" name="lines" class="draft-area lens-paste" maxlength="200000" required placeholder="Dana Whitfield, Blizzard Entertainment, Senior Technical Recruiter&#10;Kai Morita, Google, Product Manager">${esc(text)}</textarea>
  <div class="form-actions"><button type="button" class="btn outline" data-action="close">Cancel</button><button class="btn">Add these details</button></div></form>`;

// Shown on the Social Capital start screen: how to get the file, and what changed.
export const exportGuide = () => `<details class="lens-guide"><summary>How to get your LinkedIn connections file</summary>
  <ol><li>On a computer, open LinkedIn and choose <strong>Me → Settings &amp; Privacy → Data privacy → Get a copy of your data</strong>.</li>
    <li>Tick <strong>Connections</strong> and choose <strong>Request archive</strong>. LinkedIn emails a download link, usually within minutes.</li>
    <li>Add the file here. It is read on this device only.</li></ol>
  <p class="cap-sub">${esc(exportChangeNote)} The maps still work with the newer file: you add company and title for the people who matter. If you kept an older export, add both files together and they are combined.</p></details>`;
