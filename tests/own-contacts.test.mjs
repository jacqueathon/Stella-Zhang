import test from 'node:test';
import assert from 'node:assert/strict';
import {contactFrom, saveContact, removeContact, normalizeContacts, connectionRows, linkedinUrl, checkInDraft, contactLimit} from '../dist/own-contacts.mjs';
import {contactForm, contactDetail} from '../dist/own-contacts-view.mjs';
import {mapLayout, mapSize, renderNetworkMap, resetMapEdits} from '../dist/network-map.mjs';
import {buildNetwork, industryRows, demoConnections} from '../dist/social-capital.mjs';
import {filterContacts} from '../dist/contacts.mjs';
import {exportWorkspace, readWorkspaceBackup} from '../dist/workspace-backup.mjs';
import {initialState, escapeHtml as esc, safeUrl} from '../dist/core.mjs';
import {people, profiles} from '../dist/data.mjs';

const now = '2026-12-19T20:00:00.000Z';
const base = {name: ' Priya  Raman ', company: 'Experian', title: 'Marketing Analytics Manager', industry: 'Finance', city: 'Costa Mesa', relationship: 'Met at an event', url: 'linkedin.com/in/priya-raman/', notes: 'Met at the mixer.'};
const helpers = {esc, safeUrl, avatar: person => `<i>${esc(person.initials)}</i>`, companyLogo: () => '', saveButton: () => '', icon: () => ''};

test('a contact is stored in the shape the cards and mind map already read', () => {
  const [contact] = saveContact([], base, 'my-contact-1', now);
  assert.deepEqual({name: contact.name, initials: contact.initials, type: contact.type, own: contact.own, industry: contact.industry, met: contact.met, url: contact.url, lastChecked: contact.lastChecked},
    {name: 'Priya Raman', initials: 'PR', type: 'person', own: true, industry: 'Finance', met: 'Met at an event', url: 'https://www.linkedin.com/in/priya-raman', lastChecked: '2026-12-19'});
  assert.equal(contact.sourceUrl, contact.url);
  // Search and Saved only treat it like any other contact.
  assert.equal(filterContacts([contact, ...people], {}, 'costa mesa', false).visible[0].id, 'my-contact-1');
});

test('required fields, links and duplicates are checked with plain messages', () => {
  assert.throws(() => contactFrom({...base, name: ''}, 'my-contact-1', now), /name/);
  assert.throws(() => contactFrom({...base, company: ' '}, 'my-contact-1', now), /work or study/);
  assert.throws(() => contactFrom({...base, notes: 'x'.repeat(501)}, 'my-contact-1', now), /500 characters/);
  for (const bad of ['example.com/me', 'https://linkedin.com/company/acme', 'javascript:alert(1)', 'https://evil.example/linkedin.com/in/x']) assert.throws(() => linkedinUrl(bad), /LinkedIn profile link/);
  assert.equal(linkedinUrl(''), '');
  assert.equal(linkedinUrl('https://uk.linkedin.com/in/someone'), 'https://www.linkedin.com/in/someone');
  const list = saveContact([], base, 'my-contact-1', now);
  assert.throws(() => saveContact(list, {...base, name: 'priya raman', company: 'EXPERIAN'}, 'my-contact-2', now), /already in your contacts/);
  assert.equal(contactFrom({...base, relationship: 'Made up', industry: '', title: ''}, 'my-contact-3', now).met, 'Other');
  assert.equal(contactFrom({...base, industry: '', title: ''}, 'my-contact-3', now).industry, 'Other industries');
});

test('new contacts go first, edits keep the original date, and removal works', () => {
  let list = saveContact([], base, 'my-contact-1', now);
  list = saveContact(list, {name: 'Marcus Lee', company: 'Chipotle'}, 'my-contact-2', '2026-12-20T09:00:00.000Z');
  assert.deepEqual(list.map(contact => contact.id), ['my-contact-2', 'my-contact-1']);
  list = saveContact(list, {...base, title: 'Director'}, 'my-contact-1', '2027-01-05T09:00:00.000Z');
  assert.equal(list[1].title, 'Director');
  assert.equal(list[1].addedAt, now, 'editing does not change when the contact was added');
  assert.deepEqual(removeContact(list, 'my-contact-2').map(contact => contact.id), ['my-contact-1']);
  let full = [];
  for (let i = 0; i < contactLimit; i++) full = saveContact(full, {name: `Person ${i}`, company: 'Co'}, `my-contact-n${i}`, now);
  assert.throws(() => saveContact(full, {name: 'One More', company: 'Co'}, 'my-contact-extra', now), /up to 200 contacts/);
});

test('stored contacts are re-checked on read', () => {
  const [good] = saveContact([], base, 'my-contact-1', now);
  const kept = normalizeContacts([good, good, {...good, id: 'noelle-clark'}, {...good, id: 'my-contact-2', name: ''}, {...good, id: 'my-contact-3', url: 'javascript:alert(1)'}, null, 'x']);
  assert.deepEqual(kept.map(contact => contact.id), ['my-contact-1']);
  assert.deepEqual(kept[0], good);
  assert.deepEqual(normalizeContacts(undefined), []);
});

test('the mind map gains a node and a branch as soon as a contact is added', () => {
  resetMapEdits();
  const profile = profiles[0];
  const before = renderNetworkMap({people, profile, helpers});
  const [contact] = saveContact([], {...base, industry: 'Restaurants'}, 'my-contact-1', now);
  const after = renderNetworkMap({people: [contact, ...people], profile, helpers});
  assert.doesNotMatch(before, /Restaurants/);
  assert.match(after, /data-action="map-branch" data-industry="Restaurants"/);
  assert.match(after, /netmap-person is-own" data-action="map-person" data-id="my-contact-1"/);
  assert.equal(after.match(/data-action="map-person"/g).length, before.match(/data-action="map-person"/g).length + 1);
  const expanded = renderNetworkMap({people: [contact, ...people], profile, expandedId: 'my-contact-1', helpers});
  assert.match(expanded, /Met at an event · Added by you/);
  assert.match(expanded, />Open contact</);
});

test('a crowded branch shows only the people that fit and counts the rest', () => {
  resetMapEdits();
  const crowd = Array.from({length: 9}, (_, i) => contactFrom({name: `Person ${i}`, company: `Studio ${i}`, industry: 'Video games'}, `my-contact-${i}`, now));
  const layout = mapLayout([...crowd, ...people]);
  const games = layout.branches.find(branch => branch.industry === 'Video games');
  assert.equal(games.total, 11);
  assert.ok(games.leaves.length >= 2 && games.leaves.length < games.total);
  assert.equal(games.more, games.total - games.leaves.length);
  assert.equal(games.leaves[0].person.id, 'my-contact-0', 'the newest contact is always among those shown');
  const all = layout.branches.flatMap(branch => branch.leaves);
  for (const {x, y} of all) assert.ok(x >= 0 && x <= mapSize.width && y >= 0 && y <= mapSize.height);
  assert.equal(new Set(all.map(leaf => `${Math.round(leaf.x)},${Math.round(leaf.y)}`)).size, all.length, 'no two people share a spot');
  assert.match(renderNetworkMap({people: [...crowd, ...people], profile: profiles[0], helpers}), new RegExp(`11 leads · ${games.leaves.length} shown`));
  // Branches with few people keep the original layout.
  assert.ok(mapLayout(people).branches.every(branch => branch.more === 0));
});

test('added contacts count in the Social Capital bubbles', () => {
  const raw = demoConnections(Date.parse(now));
  const count = (net, name) => industryRows(net).find(row => row.name === name)?.count || 0;
  const before = buildNetwork(raw, Date.parse(now));
  const contacts = saveContact([], {name: 'Jon Okafor', company: 'Accenture', title: 'Managing Director'}, 'my-contact-1', now);
  const rows = connectionRows(contacts);
  assert.deepEqual({...rows[0], date: rows[0].date.toISOString()}, {first: 'Jon', last: 'Okafor', url: '', company: 'Accenture', title: 'Managing Director', date: now});
  const after = buildNetwork([...raw, ...rows], Date.parse(now));
  assert.equal(count(after, 'Consulting'), count(before, 'Consulting') + 1);
  assert.equal(after.people.length, before.people.length + 1);
});

test('form and detail markup escape what the student typed', () => {
  const hostile = contactFrom({name: 'A <img src=x onerror=alert(1)>', company: '"><script>alert(2)</script>', notes: '<b>bold</b>', industry: '<i>x</i>'}, 'my-contact-1', now);
  const html = contactForm(hostile, ['<u>Games</u>']) + contactDetail(hostile, {profile: profiles[0], saved: false,
    helpers: {avatar: () => '', icon: () => '', pill: text => esc(text), date: value => value}});
  assert.doesNotMatch(html, /<script|<img|<b>bold|<i>x|<u>Games/);
  assert.match(html, /data-action="contact-remove" data-id="my-contact-1"/);
  assert.match(contactForm(null), /Add to my network/);
  assert.ok(checkInDraft(hostile, profiles[0]).length <= 200);
});

test('a backup keeps added contacts and older backups still restore', () => {
  const profile = profiles[0];
  const state = {...initialState(profile), onboarded: true, contacts: saveContact([], base, 'my-contact-1', now)};
  const restored = readWorkspaceBackup(exportWorkspace(state), profile).state;
  assert.deepEqual(restored.contacts, state.contacts);
  assert.ok(!('contacts' in readWorkspaceBackup(exportWorkspace({...initialState(profile), onboarded: true}), profile).state));
});
