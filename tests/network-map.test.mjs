import test from 'node:test';
import assert from 'node:assert/strict';
import {people} from '../dist/data.mjs';
import {escapeHtml as esc, safeUrl} from '../dist/core.mjs';
import {groupByIndustry, mapLayout, mapSize, renderNetworkMap, tipMarkup} from '../dist/network-map.mjs';

const helpers = {esc, safeUrl, avatar: p => `<span class="avatar">${esc(p.name[0])}</span>`,
  companyLogo: () => '', saveButton: (id) => `<button data-action="save" data-id="${esc(id)}"></button>`, icon: () => ''};

test('every contact has an industry and people are grouped by it in ranking order', () => {
  for (const person of people) assert.ok(person.industry, person.id);
  const groups = groupByIndustry(people);
  assert.equal(groups.reduce((n, g) => n + g.people.length, 0), people.length);
  assert.deepEqual(groups.find(g => g.industry === 'Video games').people.map(p => p.id), ['crystal-mora', 'patrick-wong']);
});

test('layout keeps every node inside the map and gives each person one position', () => {
  const layout = mapLayout(people);
  const leaves = layout.branches.flatMap(b => b.leaves);
  assert.equal(leaves.length, people.length);
  for (const {x, y} of [...layout.branches, ...leaves]) {
    assert.ok(x >= 0 && x <= mapSize.width && y >= 0 && y <= mapSize.height);
  }
  const spots = new Set(leaves.map(l => `${Math.round(l.x)},${Math.round(l.y)}`));
  assert.equal(spots.size, leaves.length);
});

test('the hover window lists the six requested fields, with LinkedIn as a link', () => {
  const html = tipMarkup(people[0], {esc, safeUrl});
  for (const label of ['Name', 'Position / Title', 'Industry', 'Company', 'Location', 'LinkedIn']) assert.match(html, new RegExp(`<dt>${label}</dt>`));
  assert.match(html, /Noelle Clark/);
  assert.match(html, /Defense technology/);
  assert.match(html, /Costa Mesa, CA/);
  assert.match(html, /href="https:\/\/www\.linkedin\.com\/in\/noelle-clark-47505611"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('hover window escapes text and refuses unsafe links', () => {
  const html = tipMarkup({name: '<img src=x onerror=alert(1)>', title: 'T', company: 'C', city: 'X', sourceUrl: 'javascript:alert(1)'}, {esc, safeUrl});
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /Not listed/);
});

test('clicking a person expands only that lead; folded branches hide their people', () => {
  const html = renderNetworkMap({people, profile: {name: 'Jordan Cheng'}, expandedId: 'lisa-mcmeans', helpers});
  assert.equal((html.match(/class="netmap-card /g) || []).length, 1);
  assert.match(html, /id="netmap-card-lisa-mcmeans"/);
  assert.match(html, /data-action="person" data-id="lisa-mcmeans"/);
  assert.match(html, />JC</);
  const folded = renderNetworkMap({people, profile: {name: 'Jordan Cheng'}, collapsed: new Set(['Video games']), helpers});
  assert.doesNotMatch(folded, /data-id="crystal-mora"/);
  assert.match(folded, /data-industry="Video games"\s+aria-expanded="false"/);
});

test('people filtered out by search or Saved only are dimmed and skipped by keyboard', () => {
  const html = renderNetworkMap({people, profile: {}, visibleIds: new Set(['noelle-clark']), helpers});
  assert.match(html, /data-person-id="julio-sandez"[^>]*/);
  assert.match(html, /is-dimmed" data-person-id="julio-sandez"/);
  assert.match(html, /data-id="julio-sandez"\s+aria-expanded="false" aria-controls="netmap-card-julio-sandez" aria-hidden="true" tabindex="-1"/);
  assert.doesNotMatch(html, /is-dimmed" data-person-id="noelle-clark"/);
});
