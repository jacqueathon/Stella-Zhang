import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDossier, eventRelevance, parseEventText, customEvent, normalizeCustomEvents, findDate, readSpeaker, speakerKind, profileThemes, agendaToText, speakersToText} from '../dist/event-dossier.mjs';
import {renderDossier, reviewForm, eventTeaser} from '../dist/event-dossier-view.mjs';
import {researchedEvents, eventSnapshotDate} from '../dist/event-data.mjs';
import {profiles} from '../dist/data.mjs';
import {exportWorkspace, readWorkspaceBackup} from '../dist/workspace-backup.mjs';
import {initialState} from '../dist/core.mjs';

const [maya, jordan] = profiles;
const marketing = {...maya, focus:'Marketing & growth', degree:'MS Business Analytics',
  skills:['Marketing','Campaigns','Excel','Customer insights'], goal:'Work in marketing analytics',
  experience:'Three years in brand campaigns and marketing communications.'};
const event = id => researchedEvents.find(item => item.id === id);
const today = '2026-12-19';

test('researched events are complete, dated after the snapshot and link to https sources', () => {
  assert.equal(new Set(researchedEvents.map(item => item.id)).size, researchedEvents.length);
  for (const item of researchedEvents) {
    assert.equal(item.type, 'event');
    assert.equal(findDate(item.date), item.date, item.id);
    assert.ok(item.date > eventSnapshotDate, `${item.id} should be upcoming at the snapshot`);
    assert.equal(item.lastChecked, eventSnapshotDate);
    for (const url of [item.url, item.sourceUrl]) assert.match(url, /^https:\/\//);
    assert.ok(item.caution && item.description && item.agenda.length, item.id);
    // Everyone named in the agenda has a speaker record, so no session shows an unexplained name.
    const names = new Set(item.speakers.map(speaker => speaker.name));
    for (const slot of item.agenda) for (const name of slot.people || []) assert.ok(names.has(name), `${item.id}: ${name}`);
  }
});

test('relevance follows the profile, with the event’s main subject counting most', () => {
  const score = (id, profile) => eventRelevance(event(id), profile).score;
  assert.equal(score('smmw-2027', marketing), 100);
  assert.ok(score('smmw-2027', marketing) > score('smmw-2027', jordan));
  assert.equal(score('uc-health-cdi2-2027', maya), 100);
  assert.ok(score('uc-health-cdi2-2027', maya) > score('uci-health-care-forecast-2027', maya));
  assert.equal(eventRelevance(event('acg-oc-crisis-comms-2027'), jordan).label, 'Strong fit');
  const stretch = eventRelevance(event('acg-oc-crisis-comms-2027'), marketing);
  assert.equal(stretch.label, 'A stretch');
  assert.match(stretch.gaps[0], /Nothing in your profile points there yet/);
  // A campus career fair is never a stretch, whatever the focus.
  for (const profile of profiles) assert.ok(score('uci-spring-career-fair-2027', profile) >= 55);
});

test('a profile with target industries and roles gains those themes', () => {
  const themes = profileThemes({focus: 'Career exploration', industries: 'Healthcare, clean energy', roles: 'Data analyst', skills: ['SQL'], goal: ''});
  assert.deepEqual(themes.map(entry => entry.theme).sort(), ['data', 'healthcare']);
  assert.match(themes.find(entry => entry.theme === 'healthcare').because[0], /target industry/);
});

test('the dossier gives an itinerary, ranked speakers and three questions each', () => {
  const dossier = buildDossier(event('uci-health-care-forecast-2027'), maya, {today});
  assert.equal(dossier.itinerary.length, 11);
  assert.equal(dossier.speakers.length, 16);
  assert.equal(dossier.speakers[0].name, 'Neale Mahoney');
  for (const speaker of dossier.speakers) {
    assert.equal(speaker.questions.length, 3);
    assert.ok(speaker.questions.every(question => question.endsWith('?') && question.length < 260), speaker.name);
    assert.ok(speaker.why && speaker.approach);
  }
  // The most relevant session is marked and the break after it names its speaker.
  assert.deepEqual(dossier.mustSee.map(item => item.time), ['09:30–10:15']);
  assert.match(dossier.itinerary[4].tip, /Neale Mahoney, who speaks just before/);
  assert.equal(dossier.itinerary.filter(item => item.tip).length, 2, 'one specific tip and one general prompt');
  assert.ok(!dossier.mustSee.some(item => /Welcome/.test(item.title)));
  assert.match(dossier.introduction, /^Hi, I’m Maya, studying MS Data Science at UC Irvine\./);
  assert.deepEqual(dossier.tasks.map(task => task.due), ['2027-02-11', '2027-02-17', '2027-02-19']);
  assert.ok(dossier.tasks.every(task => task.title.length <= 160 && ['High', 'Medium', 'Low'].includes(task.priority)));
});

test('speaker types choose fitting questions', () => {
  assert.equal(speakerKind({title: 'Chief Washington Correspondent'}), 'journalist');
  assert.equal(speakerKind({title: 'Chief Information Security Officer'}), 'security');
  assert.equal(speakerKind({title: 'Founder and CEO'}), 'founder');
  assert.equal(speakerKind({title: 'Partner'}), 'leader');
  assert.equal(speakerKind({title: 'Former Vice President and Director'}), 'practitioner');
  const dossier = buildDossier(event('uci-health-care-forecast-2027'), jordan, {today});
  const former = dossier.speakers.find(speaker => speaker.name === 'Murray Ross');
  assert.ok(!former.questions.join(' ').includes('at Kaiser Permanente'), 'a former role is not asked about as current');
  const moderator = dossier.speakers.find(speaker => speaker.name === 'Julie Rovner');
  assert.match(moderator.approach, /networking break/);
});

test('events without speakers or after their date still produce a usable dossier', () => {
  const fair = buildDossier(event('uci-spring-career-fair-2027'), marketing, {today});
  assert.equal(fair.speakers.length, 0);
  assert.equal(fair.generalQuestions.length, 4);
  assert.match(fair.tasks[1].title, /^Prepare three questions to ask at/);
  const past = buildDossier(event('sznvc-workshop-4-2027'), marketing, {today: '2027-06-01'});
  assert.equal(past.upcoming, false);
  assert.deepEqual(past.tasks.map(task => task.due), ['', '', '']);
});

const pasted = `OC Product & Data Night
Thursday, March 4, 2027
6:00 PM - 8:30 PM
Location: The Cove at UCI, 5270 California Ave, Irvine, CA 92617
Tickets: Free for students, $20 general

Join product managers and data leaders from across Orange County for an evening of short talks and open networking about building data products.

Agenda
6:00 PM - Doors and networking
6:30 PM - Fireside chat: Shipping analytics products (Jane Doe, John Q. Smith; moderator Ana Lopez)
7:30 pm: Open networking

Speakers
Jane Doe, VP of Product, Acme Analytics
John Q. Smith, PhD — Director of Data Science at Globex
Moderator: Ana Lopez, Senior Recruiter, Initech
https://example.com/events/product-night`;

test('pasted event text is read into title, date, time, venue, agenda and speakers', () => {
  const {event: read, missing} = parseEventText(pasted);
  assert.deepEqual(missing, []);
  assert.equal(read.title, 'OC Product & Data Night');
  assert.equal(read.date, '2027-03-04');
  assert.equal(read.time, '6:00 PM–8:30 PM');
  assert.equal(read.venue, 'The Cove at UCI, 5270 California Ave, Irvine, CA 92617');
  assert.equal(read.price, 'Free for students, $20 general');
  assert.equal(read.url, 'https://example.com/events/product-night');
  assert.match(read.description, /^Join product managers/);
  assert.deepEqual(read.agenda.map(item => [item.time, item.kind]), [['6:00 PM', 'networking'], ['6:30 PM', 'session'], ['7:30 pm', 'networking']]);
  assert.deepEqual(read.speakers.map(speaker => [speaker.name, speaker.title, speaker.org, speaker.role]), [
    ['Jane Doe', 'VP of Product', 'Acme Analytics', 'Speaker'],
    ['John Q. Smith', 'Director of Data Science', 'Globex', 'Speaker'],
    ['Ana Lopez', 'Senior Recruiter', 'Initech', 'Moderator']]);
  assert.ok(read.speakers.every(speaker => speaker.session === 'Fireside chat: Shipping analytics products'));
});

test('unclear text reports what is missing instead of guessing', () => {
  const {event: read, missing} = parseEventText('Come along to our spring social.\nIt will be great fun for everyone who joins us this year, with food and music.');
  assert.deepEqual(missing, ['the date', 'a timed agenda', 'speakers']);
  assert.equal(read.speakers.length, 0);
  assert.equal(readSpeaker('Join us for a great evening, with food'), null);
  assert.deepEqual(['Feb 18, 2027', '18 February 2027', '2/18/2027', '2027-02-18', 'April 1-3, 2027', '31 Feb 2027', 'soon'].map(findDate),
    ['2027-02-18', '2027-02-18', '2027-02-18', '2027-02-18', '2027-04-01', '', '']);
});

test('the review form round-trips into a stored event and rejects bad input', () => {
  const {event: read} = parseEventText(pasted);
  const values = {title: read.title, date: read.date, time: read.time, organiser: 'OC Product Group', venue: read.venue, price: read.price,
    url: 'javascript:alert(1)', description: read.description, agenda: agendaToText(read.agenda), speakers: speakersToText(read.speakers)};
  const stored = customEvent(values, 'my-event-1');
  assert.equal(stored.url, '', 'only http(s) links are kept');
  assert.equal(stored.agenda.length, 3);
  assert.equal(stored.speakers.length, 3);
  assert.equal(stored.speakers[0].session, 'Fireside chat: Shipping analytics products');
  assert.throws(() => customEvent({...values, title: ''}, 'my-event-2'), /title/);
  assert.throws(() => customEvent({...values, date: 'next week'}, 'my-event-2'), /date/);
  // Stored events are re-checked: wrong ids, duplicates and damaged entries are dropped.
  const kept = normalizeCustomEvents([stored, stored, {...stored, id: 'evonexus-genai'}, {id: 'my-event-3', title: '', date: '2027-01-01'}, null]);
  assert.deepEqual(kept.map(item => item.id), ['my-event-1']);
  assert.deepEqual(normalizeCustomEvents('nope'), []);
  const dossier = buildDossier(kept[0], maya, {today});
  assert.equal(dossier.speakers.length, 3);
  assert.ok(dossier.relevance.score >= 60);
});

test('dossier markup escapes event and profile text', () => {
  const hostile = customEvent({title: '<img src=x onerror=alert(1)>', date: '2027-03-04', description: '"><script>alert(2)</script>',
    agenda: '6:00 PM - <b>Talk</b> (Jane Doe)', speakers: 'Jane Doe, <i>VP</i>, "Acme" <script>'}, 'my-event-x');
  const html = renderDossier(buildDossier(hostile, {...maya, name: '<svg onload=alert(3)>', skills: ['<u>SQL</u>']}, {today}));
  assert.doesNotMatch(html, /<script|<img|<svg|<b>Talk|<i>VP|<u>SQL/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /data-action="dossier-remove" data-id="my-event-x"/);
  assert.doesNotMatch(reviewForm(parseEventText('<script>x</script>\n"quote"')), /<script>/);
  assert.equal(eventTeaser(undefined), '');
});

test('a backup keeps events the student added and older backups still restore', () => {
  const state = {...initialState(maya), onboarded: true, customEvents: [customEvent({title: 'My meetup', date: '2027-03-04'}, 'my-event-9')]};
  const restored = readWorkspaceBackup(exportWorkspace(state), maya).state;
  assert.deepEqual(restored.customEvents.map(item => [item.id, item.title]), [['my-event-9', 'My meetup']]);
  const older = readWorkspaceBackup(exportWorkspace({...initialState(maya), onboarded: true}), maya).state;
  assert.ok(!('customEvents' in older));
});
