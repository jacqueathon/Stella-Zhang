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
  assert.match(folded, /data-industry="Video games"[^>]*aria-expanded="false"/);
});

test('people filtered out by search or Saved only are dimmed and skipped by keyboard', () => {
  const html = renderNetworkMap({people, profile: {}, visibleIds: new Set(['noelle-clark']), helpers});
  assert.match(html, /data-person-id="julio-sandez"[^>]*/);
  assert.match(html, /is-dimmed" data-person-id="julio-sandez"/);
  assert.match(html, /data-id="julio-sandez"\s+aria-expanded="false" aria-controls="netmap-card-julio-sandez" aria-hidden="true" tabindex="-1"/);
  assert.doesNotMatch(html, /is-dimmed" data-person-id="noelle-clark"/);
});

test('spring curve starts at 0, overshoots, and settles exactly at 1', async () => {
  const {springCurve, springFrames} = await import('../dist/network-map-motion.mjs');
  const s = springCurve({stiffness: 120, damping: 13});
  assert.equal(s.values[0], 0);
  assert.equal(s.values.at(-1), 1);
  assert.ok(Math.max(...s.values) > 1.01, 'a lively spring overshoots');
  assert.ok(s.duration > 400 && s.duration < 2500);
  const frames = springFrames(s, p => ({rotate: `${360 * p}deg`}));
  assert.equal(frames[0].offset, 0);
  assert.equal(frames.at(-1).offset, 1);
  assert.equal(frames.at(-1).rotate, '360deg');
});

test('the intro title keeps each initial separate from the letters that fold away', async () => {
  const {introTitle} = await import('../dist/network-map.mjs');
  const html = introTitle('Jordan <Cheng>', 'JC', esc);
  assert.match(html, /<b>J<\/b><i>ordan<\/i>/);
  assert.match(html, /<b>&lt;<\/b><i>Cheng&gt;<\/i>/);
  assert.match(html, /Your network/);
});

test('moved industries keep their new spot, removed ones leave the map until reset', async () => {
  const {mapEdits, resetMapEdits, mapLayout: layoutAgain} = await import('../dist/network-map.mjs');
  resetMapEdits();
  mapEdits.positions.set('Medical devices', {x: 123, y: 456});
  mapEdits.removed.add('Video games');
  const moved = layoutAgain(people).branches.find(b => b.industry === 'Medical devices');
  assert.deepEqual([moved.x, moved.y], [123, 456]);
  const html = renderNetworkMap({people, profile: {}, helpers});
  assert.doesNotMatch(html, /data-industry="Video games"/);
  assert.doesNotMatch(html, /data-id="crystal-mora"/);
  assert.match(html, /data-industry="Medical devices"\s+data-x="123.0" data-y="456.0"/);
  assert.match(html, /class="netmap-trash"/);
  for (const b of layoutAgain(people).branches) if (b.industry !== 'Video games') mapEdits.removed.add(b.industry);
  assert.match(renderNetworkMap({people, profile: {}, helpers}), /Every industry is in the trash/);
  resetMapEdits();
  assert.equal(mapEdits.removed.size + mapEdits.positions.size, 0);
  assert.match(renderNetworkMap({people, profile: {}, helpers}), /data-industry="Video games"/);
});

test('the map starts with industries only, and opening or searching reveals people', async () => {
  const {foldedIndustries} = await import('../dist/network-map.mjs');
  const industries = new Set(people.map(person => person.industry));
  const render = options => renderNetworkMap({people, profile: {name: 'Jordan Cheng'}, collapsed: foldedIndustries(people, options), helpers});
  const start = render();
  assert.equal((start.match(/data-action="map-branch"/g) || []).length, industries.size);
  assert.doesNotMatch(start, /data-action="map-person"/);
  assert.doesNotMatch(start, /data-link-for=/);
  const games = people.filter(person => person.industry === 'Video games');
  const opened = render({opened: new Set(['Video games'])});
  assert.equal((opened.match(/data-action="map-person"/g) || []).length, games.length);
  assert.equal((opened.match(/aria-expanded="true"/g) || []).length, 1);
  // A search opens the industry that holds a match, unless it was folded again.
  const matches = new Set([games[0].id]);
  assert.match(render({matches}), new RegExp(`data-id="${games[0].id}"`));
  assert.doesNotMatch(render({matches, closed: new Set(['Video games'])}), /data-action="map-person"/);
});

test('people follow an industry that was moved while folded', async () => {
  const {mapEdits, resetMapEdits, mapLayout} = await import('../dist/network-map.mjs');
  resetMapEdits();
  const person = people.find(item => item.industry === 'Video games');
  mapEdits.positions.set('Video games', {x: 300, y: 300});
  mapEdits.people.set(person.id, {x: 340, y: 360, branch: {x: 200, y: 280}});
  const leaf = mapLayout(people).branches.find(branch => branch.industry === 'Video games').leaves.find(item => item.person.id === person.id);
  assert.deepEqual([leaf.x, leaf.y], [440, 380]);
  resetMapEdits();
});
