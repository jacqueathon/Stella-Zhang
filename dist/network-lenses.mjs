// Network maps: sorts the connections in a LinkedIn export into separate maps by
// company, industry, type of person, what they do and when you connected.
//
// From 20 December 2026 LinkedIn's connections export no longer includes company, job
// title or email. Files from before that date still carry them. This module therefore
// also lets the student add those details back for the people who matter, paste a
// list, and combine an older full export with a newer one.
//
// Pure functions only, no DOM and no network. Works on the `net` built by social-capital.mjs.
import {accessOf, monthsAgo, normCompany, possibleTeamLead} from './social-capital.mjs';

export const exportChangeDate = '2026-12-20';
const unlistedCompany = 'Independent / unlisted', unlistedTitle = 'No title listed';
export const hasCompany = person => Boolean(person.company) && person.company !== unlistedCompany;
export const hasTitle = person => Boolean(person.title) && person.title !== unlistedTitle;

// ---- Type of person -------------------------------------------------------------
export const personTypes = Object.freeze(['Recruiters & talent', 'C-suite & founders', 'Directors & VPs', 'Managers', 'Senior specialists', 'Early career', 'Students & interns', 'Academics', 'Role not known']);
const typeRules = [
  ['Students & interns', /\b(student|intern|internship|trainee|undergraduate|mba candidate|ms candidate|phd candidate|graduate assistant|teaching assistant|apprentice)\b/],
  ['Recruiters & talent', /\b(recruit\w*|talent acquisition|talent partner|sourcer|headhunter|staffing|human resources|hr business partner|people operations|university relations)\b/],
  ['Academics', /\b(professor|lecturer|postdoc\w*|researcher|research fellow|dean|faculty|instructor|teacher)\b/],
];
export function personType(person) {
  if (!hasTitle(person)) return 'Role not known';
  const title = person.title.toLowerCase();
  for (const [name, pattern] of typeRules) if (pattern.test(title)) return name;
  if (person.sen >= 5) return 'C-suite & founders';
  if (person.sen >= 3) return 'Directors & VPs';
  if (possibleTeamLead(title)) return 'Managers';
  if (person.sen === 2) return 'Senior specialists';
  return 'Early career';
}

// ---- What they do ---------------------------------------------------------------
const functionRules = [
  ['Recruiting & HR', /\b(recruit\w*|talent|sourcer|human resources|hr|people operations|staffing)\b/],
  ['Data & analytics', /\b(data|analyst|analytics|scientist|quantitative|statistic\w*|business intelligence|insights)\b/],
  ['Engineering & IT', /\b(engineer\w*|developer|software|architect|devops|technician|programmer|it|security|sre)\b/],
  ['Product & design', /\b(product|designer|design|ux|ui|producer|creative)\b/],
  ['Marketing & communications', /\b(marketing|brand|content|communications|pr|public relations|social media|growth)\b/],
  ['Sales & customers', /\b(sales|account executive|account manager|business development|partnerships?|customer|client)\b/],
  ['Finance & accounting', /\b(financ\w*|account\w*|controller|cfo|portfolio|wealth|audit\w*|investment|treasury|tax|underwrit\w*)\b/],
  ['Operations & programmes', /\b(operations|program|programme|project|supply|logistics|process|procurement|chief of staff)\b/],
  ['Consulting & strategy', /\b(consult\w*|strategy|strategist|advis\w*)\b/],
  ['Education & research', /\b(professor|lecturer|teacher|researcher|dean|faculty|instructor|student)\b/],
  ['Health care', /\b(clinical|nurse|physician|doctor|medical|pharmac\w*|therap\w*)\b/],
  ['Legal & policy', /\b(attorney|lawyer|counsel|legal|paralegal|policy|compliance)\b/],
  ['General management', /\b(ceo|chief|founder|co-founder|president|owner|managing director|general manager|partner|vp|vice president|director)\b/],
];
export const functions = Object.freeze([...functionRules.map(rule => rule[0]), 'Other roles', 'Role not known']);
export function functionOf(person) {
  if (!hasTitle(person)) return 'Role not known';
  const title = person.title.toLowerCase();
  return functionRules.find(([, pattern]) => pattern.test(title))?.[0] || 'Other roles';
}

// ---- When you connected ---------------------------------------------------------
export const eras = Object.freeze(['In the last year', '1 to 3 years ago', '3 to 6 years ago', 'More than 6 years ago', 'Date not known']);
export function connectedEra(person, now = Date.now()) {
  if (!person.date) return 'Date not known';
  const months = monthsAgo(person.date, now);
  return months <= 12 ? eras[0] : months <= 36 ? eras[1] : months <= 72 ? eras[2] : eras[3];
}

// ---- Lenses ---------------------------------------------------------------------
export const lenses = Object.freeze([
  {id: 'company', label: 'Company', title: 'Where they work', needs: 'company'},
  {id: 'industry', label: 'Industry', title: 'Which industries you reach', needs: 'company'},
  {id: 'type', label: 'Type of person', title: 'Who they are', needs: 'title'},
  {id: 'function', label: 'What they do', title: 'What kind of work they do', needs: 'title'},
  {id: 'era', label: 'When you connected', title: 'How fresh each connection is', needs: ''},
]);
const groupOf = {
  company: person => hasCompany(person) ? person.company : 'Company not known',
  industry: person => hasCompany(person) ? person.ind : 'Company not known',
  type: person => personType(person),
  function: person => functionOf(person),
  era: (person, now) => connectedEra(person, now),
};
const fixedOrder = {type: personTypes, era: eras};
const unknownGroups = new Set(['Company not known', 'Role not known', 'Date not known']);
// The lens used to break a selected group down further.
const nextLens = {company: 'type', industry: 'company', type: 'industry', function: 'type', era: 'industry'};
export const maxGroups = 12;

const advice = {
  'Recruiters & talent': 'Recruiters know which teams are hiring. Ask one what they look for in early-career applicants.',
  'C-suite & founders': 'Senior leaders rarely handle applications, but a short, specific question can earn an introduction.',
  'Directors & VPs': 'Ask about their team’s priorities and which skills they need.',
  'Managers': 'Ask what a strong first year on their team looks like.',
  'Senior specialists': 'Experienced practitioners can tell you what the work is really like and which skills matter.',
  'Early career': 'People a few years ahead of you remember the hiring process best. Ask how they got in.',
  'Students & interns': 'Classmates become colleagues. Share leads now and they will do the same later.',
  'Academics': 'Faculty know alumni and employers. Ask who they would introduce you to.',
  'In the last year': 'These connections remember you. A follow-up now is easy and expected.',
  '1 to 3 years ago': 'Still warm. Mention what you have done since you last spoke.',
  '3 to 6 years ago': 'A short check-in note is enough to restart a connection that has gone quiet.',
  'More than 6 years ago': 'Old connections can still help. Say how you know each other and ask one small question.',
};

export function matchesFilters(person, {query = '', hiring = false, recent = false} = {}, now = Date.now()) {
  if (hiring && !person.hire) return false;
  if (recent && monthsAgo(person.date, now) > 24) return false;
  const term = query.trim().toLowerCase();
  return !term || `${person.name} ${person.company} ${person.title} ${person.ind}`.toLowerCase().includes(term);
}

function tally(people, lens, now) {
  const groups = new Map();
  for (const person of people) {
    const name = groupOf[lens](person, now);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(person);
  }
  return groups;
}

// Groups the filtered connections for one lens. At most maxGroups bubbles: the largest
// named groups, then one "Other" bubble for the rest, then the not-known bubble.
export function buildLens(net, lensId, filters = {}) {
  const lens = lenses.find(item => item.id === lensId) || lenses[0];
  const now = net.now ?? Date.now();
  const people = net.people.filter(person => matchesFilters(person, filters, now));
  const order = fixedOrder[lens.id];
  let groups = [...tally(people, lens.id, now)].map(([name, members]) => ({key: name, name, people: members, unknown: unknownGroups.has(name)}));
  groups.sort((a, b) => Number(a.unknown) - Number(b.unknown) || (order ? order.indexOf(a.name) - order.indexOf(b.name) : b.people.length - a.people.length || a.name.localeCompare(b.name)));
  const named = groups.filter(group => !group.unknown), unknown = groups.filter(group => group.unknown);
  const room = maxGroups - unknown.length;
  if (named.length > room) {
    const rest = named.splice(room - 1);
    named.push({key: '__other', name: `${rest.length} other ${lens.id === 'company' ? 'companies' : 'groups'}`, people: rest.flatMap(group => group.people), merged: rest.length, unknown: false});
  }
  groups = [...named, ...unknown].map(group => {
    const members = [...group.people].sort((a, b) => b.sen - a.sen || (b.date || 0) - (a.date || 0) || a.name.localeCompare(b.name));
    const breakdown = [...tally(members, nextLens[lens.id], now)].map(([name, list]) => ({name, count: list.length})).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 5);
    return {...group, people: members, count: members.length, access: accessOf(members, now), breakdown, advice: advice[group.name] || ''};
  });
  return {lens, groups, shown: people.length, total: net.people.length, breakdownBy: lenses.find(item => item.id === nextLens[lens.id]).label.toLowerCase(), insight: insight(lens.id, groups, people)};
}

function insight(lens, groups, people) {
  if (!people.length) return 'No connections match these filters.';
  const named = groups.filter(group => !group.unknown && group.key !== '__other');
  const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
  if (!named.length) return lens === 'era' ? 'None of these connections has a date.' : 'Add a company or job title to some connections to see this map take shape.';
  const largest = [...named].sort((a, b) => b.count - a.count)[0];
  if (lens === 'company') {
    const withRecruiter = named.filter(group => group.people.some(person => person.hire === 'recruiter')).length;
    return `Your largest cluster is ${largest.name} (${plural(largest.count, 'person', 'people')}).${withRecruiter ? ` You know a recruiter at ${plural(withRecruiter, 'company', 'companies')}.` : ''}`;
  }
  if (lens === 'industry') return `${largest.name} is where you know the most people (${largest.count}). You reach ${plural(named.length, 'industry', 'industries')} in all.`;
  if (lens === 'type') {
    const count = name => groups.find(group => group.name === name)?.count || 0;
    const senior = count('Directors & VPs') + count('C-suite & founders');
    return `You know ${plural(count('Recruiters & talent'), 'recruiter', 'recruiters')} and ${plural(senior, 'person', 'people')} at director level or above.`;
  }
  if (lens === 'function') return `Most of the people you know work in ${largest.name.toLowerCase()} (${largest.count}).`;
  const fresh = groups.find(group => group.name === eras[0])?.count || 0, old = groups.find(group => group.name === eras[3])?.count || 0;
  return `${plural(fresh, 'connection', 'connections')} made in the last year; ${old} are more than six years old.`;
}

// Bubble positions around "You", in a fixed coordinate space. Up to seven groups sit on
// one ring. More than that use two: the larger groups on the outer ring, the rest on an
// inner ring set half a step round, with smaller bubbles so nothing overlaps.
export const lensSize = {width: 1000, height: 640};
export function lensLayout(groups, {width = lensSize.width, height = lensSize.height} = {}) {
  const center = {x: width / 2, y: height / 2};
  const largest = Math.max(1, ...groups.map(group => group.count));
  const two = groups.length > 7;
  const outerCount = two ? Math.ceil(groups.length / 2) : groups.length;
  return {width, height, center, nodes: groups.map((group, index) => {
    const inner = index >= outerCount;
    // Inner bubbles use the outer ring's spacing, shifted half a step, so each sits in a gap.
    const step = 2 * Math.PI / Math.max(outerCount, 1);
    const angle = -Math.PI / 2 + (inner ? step / 2 + (index - outerCount) * step : index * step);
    const share = Math.sqrt(group.count / largest);
    const size = Math.round(two ? Math.min(inner ? 78 : 100, 60 + 40 * share) : 74 + 70 * share);
    const reach = inner ? 0.53 : 1;
    return {group, size, inner, x: center.x + Math.cos(angle) * width * (two ? 0.41 : 0.38) * reach, y: center.y + Math.sin(angle) * height * (two ? 0.4 : 0.37) * reach};
  })};
}

// ---- Details the student adds ---------------------------------------------------
const clean = (value, limit) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, limit);
// A stable key for one connection: their profile link when the export has one, else their name.
export function detailKey(person) {
  const url = String(person.url ?? '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  return /^linkedin\.com\/in\/[^/]+$/.test(url) ? url : `name:${clean(person.name ?? `${person.first ?? ''} ${person.last ?? ''}`, 80).toLowerCase()}`;
}
export const detailLimit = 1000;
export function normalizeDetails(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const kept = {};
  for (const [key, entry] of Object.entries(value)) {
    if (Object.keys(kept).length >= detailLimit) break;
    if (typeof key !== 'string' || !/^(linkedin\.com\/in\/[^/]+|name:.+)$/.test(key) || key.length > 200 || !entry || typeof entry !== 'object') continue;
    const company = clean(entry.company, 90), title = clean(entry.title, 90);
    if (company || title) kept[key] = {company, title};
  }
  return kept;
}
// Returns export-style rows with the student's details laid over what the file had.
export function applyDetails(people, details = {}) {
  return people.map(person => {
    const added = details[detailKey(person)];
    const [first, ...rest] = String(person.name).split(' ');
    return {first, last: rest.join(' '), url: person.url || '', date: person.date || null,
      company: added?.company || (hasCompany(person) ? person.company : ''), title: added?.title || (hasTitle(person) ? person.title : '')};
  });
}
export function coverage(people) {
  const company = people.filter(hasCompany).length, title = people.filter(hasTitle).length;
  return {total: people.length, company, title, bare: people.length > 0 && company === 0 && title === 0};
}

// Reads lines pasted from a spreadsheet or typed by hand: Name, Company, Title.
// Tabs or commas separate the parts. Returns the matched updates and the lines it could not place.
export function parseDetailLines(text, people) {
  const byName = new Map();
  for (const person of people) {
    const key = clean(person.name, 80).toLowerCase();
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(person);
  }
  const updates = {}, unmatched = [], ambiguous = [];
  for (const line of String(text ?? '').split(/\r?\n/).slice(0, 2000)) {
    if (!line.trim()) continue;
    const parts = (line.includes('\t') ? line.split('\t') : line.split(',')).map(part => part.trim().replace(/^"|"$/g, ''));
    const [name, company = '', ...rest] = parts;
    if (/^(name|first name|full name)$/i.test(name)) continue;
    const found = byName.get(clean(name, 80).toLowerCase());
    if (!found) { unmatched.push(name); continue; }
    if (found.length > 1) { ambiguous.push(name); continue; }
    const entry = {company: clean(company, 90), title: clean(rest.join(', '), 90)};
    if (entry.company || entry.title) updates[detailKey(found[0])] = entry;
  }
  return {updates, unmatched, ambiguous};
}

// Combines rows from several exports of the same account. The same person (by profile
// link, else by name) appears once, keeping company and title from whichever file has them.
export function mergeConnections(...lists) {
  const merged = new Map();
  for (const row of lists.flat()) {
    if (!row) continue;
    const key = detailKey({url: row.url, name: `${row.first} ${row.last}`});
    const known = merged.get(key);
    if (!known) { merged.set(key, {...row}); continue; }
    known.company ||= row.company; known.title ||= row.title; known.url ||= row.url;
    if (row.date && (!known.date || row.date < known.date)) known.date = row.date;
  }
  return [...merged.values()];
}

// Keep every imported row in its original position so the session can
// distinguish imports from personal contacts. Never modify either input.
// Name alone is too weak to merge records across these two sources.
export function addContactRows(imports, contacts) {
  const identity = row => {
    const key = detailKey(row);
    return key.startsWith('name:') ? JSON.stringify([key,normCompany(row.company),clean(row.title,90).toLowerCase()]) : key;
  };
  const saved = new Map(contacts.map(row => [identity(row),row]));
  const rows = imports.map(row => {
    const key = identity(row), contact = saved.get(key);
    if (!contact) return row;
    saved.delete(key);
    return {...row, company: contact.company || row.company, title: contact.title || row.title};
  });
  return [...rows,...saved.values()];
}

// Companies from the student's ranked jobs where they know nobody yet.
export function targetGaps(net, rankedJobs = [], limit = 4) {
  const known = new Set(net.people.filter(hasCompany).map(person => normCompany(person.company)));
  const seen = new Set(), gaps = [];
  for (const job of rankedJobs) {
    const key = normCompany(job.company);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (!known.has(key)) gaps.push(job.company);
    if (gaps.length === limit) break;
  }
  return gaps;
}
