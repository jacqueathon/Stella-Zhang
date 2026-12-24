import test from 'node:test';
import assert from 'node:assert/strict';
import {saveContact, normalizeContacts, metAt, contactFrom} from '../dist/own-contacts.mjs';
import {contactForm, contactDetail} from '../dist/own-contacts-view.mjs';
import {buildDossier} from '../dist/event-dossier.mjs';
import {renderDossier} from '../dist/event-dossier-view.mjs';
import {researchedEvents} from '../dist/event-data.mjs';
import {profiles} from '../dist/data.mjs';

const now = '2027-02-18T23:00:00.000Z';
const event = researchedEvents.find(item => item.id === 'uci-health-care-forecast-2027');
const met = {name: 'Priya Raman', company: 'MemorialCare', title: 'Data Analyst', relationship: 'Met at an event', notes: 'Talked about readmission dashboards.', eventId: event.id, eventTitle: event.title};

test('a contact added from a dossier remembers the event, and editing keeps it', () => {
  let contacts = saveContact([], met, 'my-contact-1', now);
  contacts = saveContact(contacts, {name: 'Someone Else', company: 'Acme'}, 'my-contact-2', now);
  assert.deepEqual(metAt(contacts, event.id).map(contact => contact.name), ['Priya Raman']);
  assert.deepEqual(metAt(contacts, 'another-event'), []);
  assert.deepEqual(metAt(contacts, ''), [], 'contacts with no event are never listed under an empty id');
  // The edit form does not resend the event; the link is kept.
  contacts = saveContact(contacts, {name: 'Priya Raman', company: 'MemorialCare', title: 'Senior Data Analyst'}, 'my-contact-1', now);
  assert.equal(metAt(contacts, event.id)[0].title, 'Senior Data Analyst');
  assert.deepEqual(normalizeContacts(contacts), contacts, 'the event link survives being stored and read back');
  assert.equal(contactFrom({...met, eventId: '../../x <script>'}, 'my-contact-3', now).eventId, '');
});

test('the dossier lists who was met and offers follow-up actions', () => {
  const dossier = buildDossier(event, profiles[1], {today: '2027-02-19'});
  const contacts = saveContact([], met, 'my-contact-1', now);
  const withPeople = renderDossier(dossier, {met: metAt(contacts, event.id)});
  assert.match(withPeople, /Who did you meet\?/);
  assert.match(withPeople, /Priya Raman[\s\S]*Data Analyst · MemorialCare[\s\S]*data-action="dossier-thanks" data-id="my-contact-1"/);
  assert.match(renderDossier(dossier, {met: []}), /while you still remember the conversation/);
  assert.match(renderDossier(buildDossier(event, profiles[1], {today: '2026-12-19'}), {met: []}), /Come back after the event/);
  assert.doesNotMatch(renderDossier(dossier), /Who did you meet/, 'the section is left out when own contacts are not available');
  const hostile = saveContact([], {...met, name: 'A <img src=x>', notes: '<script>x</script>'}, 'my-contact-9', now);
  assert.doesNotMatch(renderDossier(dossier, {met: metAt(hostile, event.id)}), /<img src=x>|<script>x/);
});

test('the add form starts from the event and the contact shows where they were met', () => {
  const form = contactForm(null, [], {relationship: 'Met at an event', notes: 'Met at the conference.', eventId: event.id, eventTitle: event.title});
  assert.match(form, new RegExp(`name="eventId" value="${event.id}"`));
  assert.match(form, /Someone you met at 36th Annual Health Care Forecast Conference/);
  assert.match(form, /<option selected>Met at an event<\/option>/);
  assert.match(form, />Met at the conference\.<\/textarea>/);
  assert.doesNotMatch(contactForm(null, []), /name="eventId"/);
  const [contact] = saveContact([], met, 'my-contact-1', now);
  const detail = contactDetail(contact, {profile: profiles[1], saved: false, helpers: {avatar: () => '', icon: () => '', pill: text => text, date: value => value}});
  assert.match(detail, /<small>Met at<\/small><strong>36th Annual Health Care Forecast Conference<\/strong>/);
});
