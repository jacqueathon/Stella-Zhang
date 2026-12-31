import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {people} from '../dist/data.mjs';
import {leadershipSources} from '../dist/directory-source-policy.mjs';
import {directoryPeople, prioritise} from '../dist/priority-directory.mjs';
import {contactFrom} from '../dist/own-contacts.mjs';
import {leadRatings} from '../dist/lead-ratings.mjs';
import {aiMatch, employerIndustry, industryPanel, industryShares, leadIndustry, rankLeads, roleKey, unclassified} from '../dist/lead-ranking.mjs';

const now = Date.parse('2026-12-28T12:00:00Z');
const esc = value => String(value).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const row = (n, title, company) => ({id: 'net-' + String(n).repeat(24), name: 'Person ' + n, title, company, topic: 'Leadership', kind: 'speaker',
  source_url: 'https://ics.uci.edu/event/test/', school: '', checked_on: '2026-12-20'});

test('directory leads use the employer’s industry, not their job function', () => {
  const [cfo, unknown] = directoryPeople([], [row(1, 'Chief Financial Officer', 'Masimo'), row(2, 'Marketing Director', 'Some Startup')]);
  assert.equal(cfo.industry, 'Medical devices');
  assert.equal(unknown.industry, unclassified);
  for (const company of new Set(Object.values(leadershipSources))) assert.ok(employerIndustry(company), company);
  assert.equal(employerIndustry('Rivianesque'), '');
});
test('equal industries show equal shares and unclassified leads stay visible', () => {
  const list = ['A', 'B', 'C'].map(industry => ({industry}));
  assert.deepEqual(industryShares(list).map(r => r.percent), [33, 33, 33]);
  const many = Array.from({length: 30}, (_, i) => ({industry: i < 12 ? 'Finance' : i < 15 ? '' : 'Industry ' + i}));
  const shares = industryShares(many);
  assert.equal(shares.length, 8);
  assert.equal(shares.reduce((sum, r) => sum + r.count, 0), 30);
  assert.deepEqual(shares.at(-1), {name: unclassified, count: 3, percent: 10});
  assert.deepEqual(industryShares([]), []);
  assert.match(industryPanel([], esc, true), /No leads match/);
  assert.doesNotMatch(industryPanel([{industry: '<img src=x>'}], esc), /<img/);
});
test('every lead is ranked and equal points share a rank', () => {
  const lead = (name, points) => ({name, priority: {points}});
  const ranked = rankLeads([lead('D', 0), lead('B', 22), lead('A', 50), lead('C', 22)]);
  assert.deepEqual(ranked.map(p => [p.name, p.rank.position, p.rank.tied, p.rank.level]),
    [['A', 1, false, 'Strong match'], ['B', 2, true, 'Good match'], ['C', 2, true, 'Good match'], ['D', 4, false, 'No match yet']]);
  const own = contactFrom({name: 'Sam Lee', company: 'Local Shop', relationship: 'Colleague or former colleague'}, 'my-contact-1', '2026-12-20T00:00:00Z');
  const list = rankLeads(prioritise([...people, own], {focus: 'Finance & business', skills: []}, [], [], now));
  assert.equal(list.length, 7);
  assert.equal(list.find(p => p.own).priority.reasons[0], 'You already know them');
});
test('AI ratings change the order by field and never touch a student’s own contacts', () => {
  const list = directoryPeople([], [row(1, 'General Counsel', 'Masimo'), row(2, 'Chief of Staff', 'Rivian')]);
  const ratings = {roles: {[roleKey('Chief of  Staff', 'RIVIAN')]: {scores: {operations: 3, finance: 1}, industry: 'Automotive'}}};
  const top = focus => prioritise(list, {focus, skills: []}, [], [], now, ratings)[0];
  assert.equal(top('Operations & supply chain').company, 'Rivian');
  assert.deepEqual(top('Operations & supply chain').priority.reasons, ['Networking AI · strong role for operations']);
  assert.equal(top('Finance & business').priority.points, 0);
  assert.equal(aiMatch({...list[1], own: true}, ['operations'], ratings), null);
  assert.equal(aiMatch({title: 'constructor', company: ''}, ['operations'], ratings), null);
  const guess = {roles: {[roleKey('CEO', 'Some Startup')]: {scores: {}, industry: 'Technology'}}};
  assert.equal(leadIndustry({title: 'CEO', company: 'Some Startup', directory: true}, guess), 'Technology');
});
test('published ratings hold only roles and valid scores', async () => {
  const fields = (await readFile(new URL('../collectors/network-ranking/rank.py', import.meta.url), 'utf8')).match(/FIELDS = \[([^\]]+)\]/)[1].match(/\w+/g);
  const names = people.map(p => p.name.toLowerCase());
  for (const [key, value] of Object.entries(leadRatings.roles)) {
    assert.deepEqual(Object.keys(value).sort(), ['industry', 'scores']);
    assert.deepEqual(Object.keys(value.scores).sort(), [...fields].sort());
    for (const score of Object.values(value.scores)) assert.ok([0, 1, 2, 3].includes(score));
    assert.ok(!names.some(name => key.includes(name)));
  }
});
