import {classifyTitle} from './discovery-functions.mjs';

const normalise = text => String(text??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();

export function filterContacts(contacts, leads, query, savedOnly) {
  const terms = normalise(query).split(/\s+/).filter(Boolean);
  const saved = contacts.filter(person => Boolean(leads[person.id]));
  const candidates = savedOnly ? saved : contacts;
  return {
    savedCount: saved.length,
    visible: candidates.filter(person => {
      if (!terms.length) return true;
      // Use the same title taxonomy as Discover. Never index a private note or draft.
      const fields = normalise([person.name, person.company, person.city, person.region, person.state,
        person.title, person.focus, person.topic, person.industry, person.school, ...(person.education?.schools||[]),
        ...classifyTitle(person.title).functions].join(' '));
      return terms.every(term => fields.includes(term));
    })
  };
}
