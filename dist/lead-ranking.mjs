// Ranking and industry shares for the leads in Network > Priority contacts.
// Pure functions only: no DOM and no network.
import {leadRatings} from './lead-ratings.mjs';

const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');

// Industry comes from the employer, not from the person's job. Unknown employers stay unclassified.
export const unclassified = 'Not classified';
const employers = [
  ['Medical devices', /^(edwards lifesciences|masimo)\b/],
  ['Healthcare', /^(caloptima|memorialcare|kaiser permanente|southern california permanente|uc irvine school of medicine)\b/],
  ['Education', /^(university of california|uc irvine|uci|the paul merage school|stanford university|johns hopkins)\b/],
  ['Technology', /^(ingram micro|alteryx|western digital)\b/],
  ['Finance', /^(experian|capital group|pimco)\b/],
  ['Insurance', /^pacific life\b/],
  ['Automotive finance', /^hyundai capital\b/],
  ['Automotive', /^(rivian|american honda)\b/],
  ['Manufacturing', /^(ttm technologies|itt inc)\b/],
  ['Restaurants', /^chipotle\b/],
  ['Staffing & consulting', /^(robert half|mehlman consulting)\b/],
  ['Media & entertainment', /^(social media examiner|calmatters|kff health news|tradeoffs)\b/],
  ['Government & non-profit', /^(metropolitan water district|national academy for state health policy)\b/],
];
export function employerIndustry(company) {
  const name = clean(company).toLowerCase();
  return employers.find(([, pattern]) => pattern.test(name))?.[0] || '';
}

// ---- Networking AI ratings ------------------------------------------------------
export const roleKey = (title, company) => `${clean(title)}|${clean(company)}`.toLowerCase();
function roleOf(person, ratings) {
  // Contacts a student typed in are private and are never rated, even if a public role matches.
  const roles = ratings?.roles;
  if (person.own || person.imported || !roles) return null;
  const key = roleKey(person.title, person.company);
  return Object.hasOwn(roles, key) ? roles[key] : null;
}
// The student's best-rated field for this role. Matching happens in the browser.
export function aiMatch(person, directions, ratings = leadRatings) {
  const scores = roleOf(person, ratings)?.scores;
  if (!scores) return null;
  const best = directions.filter(field => Object.hasOwn(scores, field) && [2, 3].includes(scores[field]))
    .sort((a, b) => scores[b] - scores[a])[0];
  if (!best) return null;
  return {field: best, points: scores[best] === 3 ? 14 : 8, label: scores[best] === 3 ? 'strong' : 'useful'};
}
export function leadIndustry(person, ratings = leadRatings) {
  if (!person.directory) return clean(person.industry) || unclassified;
  return employerIndustry(person.company) || clean(roleOf(person, ratings)?.industry) || unclassified;
}

// ---- Rank -----------------------------------------------------------------------
export const strongMatchPoints = 45;
export function matchLevel(points) {
  return points >= strongMatchPoints ? 'Strong match' : points >= 22 ? 'Good match' : points > 0 ? 'Some overlap' : 'No match yet';
}
// Equal points share a rank, so the list never implies a difference that is not there.
export function rankLeads(people) {
  const points = person => person.priority?.points || 0;
  const sorted = [...people].sort((a, b) => points(b) - points(a) || a.name.localeCompare(b.name));
  const counts = new Map();
  for (const person of sorted) counts.set(points(person), (counts.get(points(person)) || 0) + 1);
  let position = 0;
  return sorted.map((person, index) => {
    if (!index || points(person) !== points(sorted[index - 1])) position = index + 1;
    return {...person, rank: {position, total: sorted.length, tied: counts.get(points(person)) > 1, level: matchLevel(points(person))}};
  });
}

// ---- Industry shares ------------------------------------------------------------
// Each share is rounded on its own, so equal groups always show equal percentages.
export function industryShares(people, limit = 8) {
  const counts = new Map();
  for (const person of people) {
    const name = leadIndustry(person);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  let rows = [...counts].map(([name, count]) => ({name, count}))
    .sort((a, b) => Number(a.name === unclassified) - Number(b.name === unclassified) || b.count - a.count || a.name.localeCompare(b.name));
  if (rows.length > limit) {
    const known = rows.filter(row => row.name !== unclassified), unknown = rows.filter(row => row.name === unclassified);
    const rest = known.splice(limit - 1 - unknown.length);
    rows = [...known, {name: `${rest.length} other industries`, count: rest.reduce((sum, row) => sum + row.count, 0)}, ...unknown];
  }
  const total = people.length;
  return rows.map(row => ({...row, percent: Math.round(row.count * 100 / total)}));
}

export function industryPanel(people, esc, filtered = false) {
  const leads = `${people.length} ${filtered ? 'matching ' : ''}${people.length === 1 ? 'lead' : 'leads'}`;
  return `<section class="panel lead-industries" id="leadIndustries" aria-labelledby="leadIndustriesTitle">
    <div class="lead-industries-head"><h2 id="leadIndustriesTitle">Leads by industry</h2><span>${leads}</span></div>
    ${people.length ? `<ul>${industryShares(people).map(row => `<li>
      <span class="lead-industry-name">${esc(row.name)}</span>
      <span class="lead-industry-value"><strong>${row.percent || '&lt;1'}%</strong> ${row.count} ${row.count === 1 ? 'lead' : 'leads'}</span>
      <span class="lead-industry-bar" aria-hidden="true"><i style="width:${Math.max(row.percent, 1)}%"></i></span></li>`).join('')}</ul>`
    : '<p>No leads match these filters.</p>'}
  </section>`;
}

export function rankLine(person, esc) {
  const {position, total, tied, level} = person.rank;
  return `<p class="lead-rank"><strong>#${position}</strong><span>of ${total}${tied ? ' · tied' : ''}</span><b data-level="${esc(level.split(' ')[0].toLowerCase())}">${esc(level)}</b></p>`;
}
