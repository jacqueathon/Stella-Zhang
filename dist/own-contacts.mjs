// Contacts the student adds themselves. They sit alongside the researched recruiter
// snapshot in Priority contacts and the mind map, and are stored in the browser
// workspace with tasks and leads. Pure functions only: no DOM and no network.
import {connectionDraft} from './core.mjs';

export const contactLimit = 200;
export const relationships = Object.freeze(['Other', 'Met at an event', 'Classmate or alumni', 'Colleague or former colleague', 'Introduced by someone', 'Recruiter I spoke with', 'Friend or family', 'Found online']);
export const suggestedIndustries = Object.freeze(['Technology', 'Finance', 'Consulting', 'Healthcare', 'Medical devices', 'Defense technology', 'Automotive', 'Video games', 'Media & entertainment', 'Retail & consumer', 'Education', 'Government & non-profit', 'Energy & industrial', 'Real estate']);

const text = (value, limit) => {
  const clean = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (clean.length > limit) throw new Error(`Shorten the entry to ${limit} characters.`);
  return clean;
};

// Only LinkedIn profile links are kept, in the form the rest of the app recognises.
export function linkedinUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  let url;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { throw new Error('Enter a LinkedIn profile link such as linkedin.com/in/name, or leave it empty.'); }
  if (!/^([a-z]{2,3}\.)?linkedin\.com$/i.test(url.hostname) || !/^\/in\/[^/]+\/?$/.test(url.pathname)) {
    throw new Error('Enter a LinkedIn profile link such as linkedin.com/in/name, or leave it empty.');
  }
  return `https://www.linkedin.com${url.pathname.replace(/\/$/, '')}`;
}

export const contactInitials = name => String(name).trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();

// Builds the stored record from form values. Throws a plain message the form can show.
export function contactFrom(values, id, now = new Date().toISOString(), previous) {
  const name = text(values.name, 70);
  if (!name) throw new Error('Enter the person’s name.');
  const company = text(values.company, 90);
  if (!company) throw new Error('Enter where they work or study.');
  const relationship = relationships.includes(values.relationship) ? values.relationship : 'Other';
  const url = linkedinUrl(values.url);
  return {
    id, type: 'person', own: true, name, initials: contactInitials(name), colour: 'teal',
    title: text(values.title, 90) || 'Role not listed', company,
    industry: text(values.industry, 50) || 'Other industries',
    city: text(values.city, 60), state: '', region: '',
    focus: relationship, relationship, met: relationship,
    notes: text(values.notes, 500),
    // The event where the student met this person, when added from an event dossier.
    eventId: /^[a-z0-9-]{1,80}$/.test(String(values.eventId ?? '')) ? String(values.eventId) : previous?.eventId || '',
    eventTitle: text(values.eventTitle, 140) || previous?.eventTitle || '',
    url, sourceUrl: url, source: 'Added by you',
    addedAt: previous?.addedAt || now, lastChecked: (previous?.addedAt || now).slice(0, 10),
    caution: 'You added this contact. Keep their details up to date yourself.', activity: '',
  };
}

// Stored contacts are re-checked on read so a damaged workspace cannot break the page.
export function normalizeContacts(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set(), kept = [];
  for (const entry of value) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.startsWith('my-contact-') || seen.has(entry.id)) continue;
    try {
      const addedAt = typeof entry.addedAt === 'string' && Number.isFinite(Date.parse(entry.addedAt)) ? entry.addedAt : new Date(0).toISOString();
      kept.push(contactFrom({name: entry.name, title: entry.title === 'Role not listed' ? '' : entry.title, company: entry.company,
        industry: entry.industry, city: entry.city, relationship: entry.met, notes: entry.notes, url: entry.url,
        eventId: entry.eventId, eventTitle: typeof entry.eventTitle === 'string' ? entry.eventTitle.slice(0, 140) : ''}, entry.id, addedAt));
      seen.add(entry.id);
    } catch { /* skip a damaged entry */ }
    if (kept.length === contactLimit) break;
  }
  return kept;
}

// Adds a contact at the front (newest first) or replaces the one with the same id.
export function saveContact(contacts, values, id, now) {
  const list = normalizeContacts(contacts);
  const previous = list.find(contact => contact.id === id);
  const contact = contactFrom(values, id, now, previous);
  const twin = list.find(other => other.id !== id && other.name.toLowerCase() === contact.name.toLowerCase() && other.company.toLowerCase() === contact.company.toLowerCase());
  if (twin) throw new Error(`${twin.name} at ${twin.company} is already in your contacts.`);
  if (previous) return list.map(item => item.id === id ? contact : item);
  if (list.length >= contactLimit) throw new Error(`You can keep up to ${contactLimit} contacts here. Remove one to add another.`);
  return [contact, ...list];
}

// People the student recorded meeting at one event, newest first.
export const metAt = (contacts, eventId) => normalizeContacts(contacts).filter(contact => contact.eventId && contact.eventId === eventId);
export const removeContact = (contacts, id) => normalizeContacts(contacts).filter(contact => contact.id !== id);

// Rows in the shape Social Capital reads from a LinkedIn export, so added contacts
// count in its reach bubbles. An online lead alone is not an established connection.
export function connectionRows(contacts) {
  return normalizeContacts(contacts).filter(contact => contact.met !== 'Found online').map(contact => {
    const [first, ...rest] = contact.name.split(' ');
    return {first, last: rest.join(' '), url: contact.url, company: contact.company, title: contact.title === 'Role not listed' ? '' : contact.title, date: new Date(contact.addedAt)};
  });
}

// A short, editable check-in note. Template only; nothing is sent.
export function checkInDraft(contact, profile, cue) {
  if (['Found online','Classmate or alumni','Other'].includes(contact.met)) return connectionDraft(contact, profile || {},cue);
  const first = contact.name.split(' ')[0], me = String(profile?.name || '').split(' ')[0];
  const opener = {
    'Met at an event': 'it was good to meet you recently',
    'Colleague or former colleague': 'I hope things are going well since we worked together',
    'Introduced by someone': 'thank you for making time after the introduction',
    'Recruiter I spoke with': 'thank you for speaking with me',
  }[contact.met] || 'I hope you are well';
  if(cue){
    const personalised='Hi '+first+', '+opener+'. I’d love to hear about '+cue.topic+'. Could we chat for 15 minutes?';
    return personalised.length<=200?personalised:connectionDraft(contact,profile||{},cue);
  }
  const focus = String(profile?.focus || '').toLowerCase();
  const note = `Hi ${first}, ${opener}. I’m exploring ${focus || 'my next step'} and would value 15 minutes to hear about your work at ${contact.company}.${me ? ` Thanks, ${me}` : ''}`;
  return note.length <= 200 ? note : connectionDraft(contact, profile || {},cue);
}
