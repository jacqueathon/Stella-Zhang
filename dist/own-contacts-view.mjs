import {contactCue} from './network-topics.mjs';
// Markup for contacts the student adds: the add / edit form and the detail dialog.
// app.mjs owns state and click handling. Every value is escaped here.
import {escapeHtml as esc, safeUrl} from './core.mjs';
import {relationships, suggestedIndustries, checkInDraft} from './own-contacts.mjs';

const input = (label, name, value, extra = '') => `<label>${label}<input name="${name}" value="${esc(value ?? '')}" ${extra}></label>`;

// industries: names already on the map, offered first so new contacts join existing branches.
// preset: starting values when adding someone met at an event ({relationship, notes, eventId, eventTitle}).
export function contactForm(contact, industries = [], preset = {}) {
  const options = [...new Set([...industries, ...suggestedIndustries])];
  const title = contact?.title === 'Role not listed' ? '' : contact?.title;
  return `<form id="contactForm"${contact ? ` data-id="${esc(contact.id)}"` : ''}>
    <p class="facts">${preset.eventTitle ? `Someone you met at ${esc(preset.eventTitle)}. They join Priority contacts and your mind map straight away, and follow your progress sync settings.`
      : 'Add someone you already know or have met. They appear in Priority contacts and on your mind map straight away, and follow your progress sync settings.'}</p>
    ${preset.eventId ? `<input type="hidden" name="eventId" value="${esc(preset.eventId)}"><input type="hidden" name="eventTitle" value="${esc(preset.eventTitle || '')}">` : ''}
    <p id="contactFormError" class="cap-error" role="alert" hidden></p>
    <div class="form-grid">
      ${input('Name', 'name', contact?.name, 'required maxlength="70" autocomplete="off"')}
      ${input('Company or school', 'company', contact?.company, 'required maxlength="90"')}
      ${input('Job title', 'title', title, 'maxlength="90" placeholder="Product analyst"')}
      <label>Industry<input name="industry" list="contactIndustries" value="${esc(contact?.industry === 'Other industries' ? '' : contact?.industry ?? '')}" maxlength="50" placeholder="Choose or type one">
        <datalist id="contactIndustries">${options.map(name => `<option value="${esc(name)}">`).join('')}</datalist></label>
      ${input('City', 'city', contact?.city, 'maxlength="60" placeholder="Irvine"')}
      <label>How you know them<select name="relationship">${relationships.map(name => `<option${name === (contact?.met || preset.relationship || relationships[0]) ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
    </div>
    ${input('LinkedIn profile (optional)', 'url', contact?.url, 'maxlength="200" placeholder="linkedin.com/in/name" inputmode="url"')}
    <label>Notes for yourself (optional)<textarea name="notes" class="draft-area" maxlength="500" placeholder="Where you met, what you talked about, what to follow up on">${esc(contact?.notes ?? preset.notes ?? '')}</textarea></label>
    <div class="form-actions">${contact ? `<button type="button" class="text-button" data-action="contact-remove" data-id="${esc(contact.id)}">Remove contact</button>` : ''}
      <button type="button" class="btn outline" data-action="close">Cancel</button><button class="btn">${contact ? 'Save changes' : 'Add to my network'}</button></div>
  </form>`;
}

// helpers: {avatar, icon, pill, date}
export function contactDetail(contact, {profile, draft, saved, helpers, cue}) {
  const {avatar, icon, pill, date} = helpers;
  const url = safeUrl(contact.url);
  const note = draft ?? checkInDraft(contact, profile,cue);
  return `<div class="person-row">${avatar(contact, 'big')}<div class="info"><strong>${esc(contact.title)}</strong><small>${esc([contact.company, contact.city].filter(Boolean).join(' · '))}</small></div>${pill('Your contact', 'teal')}</div>
    <div class="detail-grid"><div class="detail-item"><small>How you know them</small><strong>${esc(contact.met)}</strong></div><div class="detail-item"><small>Industry</small><strong>${esc(contact.industry)}</strong></div>
      <div class="detail-item"><small>${contact.eventTitle ? 'Met at' : 'Added'}</small><strong>${esc(contact.eventTitle || date(contact.lastChecked))}</strong></div><div class="detail-item"><small>LinkedIn</small><strong>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open profile ↗</a>` : 'Not added'}</strong></div></div>
    ${contact.notes ? `<h3>Your notes</h3><p>${esc(contact.notes)}</p>` : ''}
    ${contactCue(cue,contact)}
    <h3>Check-in note</h3><p class="facts">A starting point based on how you know them. Rewrite it in your own words before sending.</p>
    <textarea class="draft-area" id="connectionDraft" data-draft="connection" data-person="${esc(contact.id)}" maxlength="200" aria-label="Check-in note">${esc(note)}</textarea>
    <div class="draft-actions"><small id="draftCount">${note.length}/200 characters · Draft, not sent</small><button class="btn outline small" data-action="copy" data-target="connectionDraft">${icon('copy')} Copy draft</button></div>
    <div class="modal-actions"><button class="btn" data-action="save-detail" data-id="${esc(contact.id)}" data-type="person" aria-pressed="${saved}">${icon('bookmark')} ${saved ? 'Saved to my progress' : 'Track in my progress'}</button>
      <button class="btn outline" data-action="contact-meeting" data-id="${esc(contact.id)}">${icon('calendar')} Plan a conversation</button>
      <button class="btn outline" data-action="contact-edit" data-id="${esc(contact.id)}">Edit contact</button></div>`;
}
