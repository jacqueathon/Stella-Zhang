// Markup for the event dossier. app.mjs owns state and click handling; this module only
// turns a dossier (see event-dossier.mjs) into HTML. Every value is escaped here.
import {escapeHtml as esc, safeUrl} from './core.mjs';
import {agendaToText, speakersToText} from './event-dossier.mjs';

// The stylesheet is added on first use so both entry pages pick it up without editing them.
export function ensureDossierStyles(doc = globalThis.document) {
  if (!doc?.head || doc.getElementById('event-dossier-style')) return;
  const link = doc.createElement('link');
  link.id = 'event-dossier-style';
  link.rel = 'stylesheet';
  link.href = '/event-dossier.css';
  doc.head.append(link);
}

const day = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'}) : 'Date not set';
const when = event => event.endDate && event.endDate !== event.date ? `${day(event.date)} to ${day(event.endDate)}` : day(event.date);
const fitClass = {'Strong fit': 'strong', 'Worth a look': 'some', 'A stretch': 'low', High: 'strong', Some: 'some', Low: 'low'};
const copyButton = (label, value) => `<button type="button" class="text-button dossier-copy" data-action="dossier-copy" data-text="${esc(value)}">${esc(label)}</button>`;

function facts(event) {
  const rows = [['Date', when(event)], ['Time', event.time || 'Not published'], ['Where', [event.venue, event.city].filter(Boolean).join(', ') || 'Not published'],
    ['Cost', event.price || 'Not published'], ['Who it is for', event.audience || 'Not stated']];
  return `<div class="detail-grid dossier-facts">${rows.map(([label, value]) => `<div class="detail-item"><small>${label}</small><strong>${esc(value)}</strong></div>`).join('')}</div>`;
}

function relevance({relevance: fit}) {
  return `<section class="panel dossier-fit" aria-labelledby="dossierFit">
    <div class="dossier-fit-head"><div><p class="eyebrow">WHY THIS EVENT, FOR YOU</p><h3 id="dossierFit">${esc(fit.label)}</h3></div>
      <div class="dossier-meter ${fitClass[fit.label]}" role="img" aria-label="Relevance ${fit.score} out of 100"><span style="width:${fit.score}%"></span><b>${fit.score}</b></div></div>
    ${fit.reasons.length ? `<ul class="dossier-reasons">${fit.reasons.map(reason => `<li>${esc(reason)}</li>`).join('')}</ul>` : ''}
    ${fit.gaps.map(gap => `<p class="dossier-gap">${esc(gap)}</p>`).join('')}
    <p class="facts">Relevance compares the event’s subjects with your focus, skills and goals. It says nothing about whether you will be admitted or hired.</p>
  </section>`;
}

function timeline(dossier) {
  const {event, itinerary} = dossier;
  if (!itinerary.length) return '';
  return `<section aria-labelledby="dossierPlan"><div class="section-heading"><div><p class="eyebrow">ITINERARY</p><h2 id="dossierPlan">Your plan for the day</h2></div></div>
    ${event.agendaNote ? `<p class="facts dossier-note">${esc(event.agendaNote)}</p>` : ''}
    <ol class="dossier-timeline">${itinerary.map(item => `<li class="${item.kind}${item.priority ? ' priority' : ''}">
      <span class="dossier-time">${esc(item.time)}</span>
      <div><strong>${esc(item.title)}</strong>${item.priority ? '<span class="pill dossier-priority">Priority for you</span>' : ''}
        ${item.people.length ? `<p class="facts">${esc(item.people.join(' · '))}</p>` : ''}
        ${item.note ? `<p class="facts">${esc(item.note)}</p>` : ''}
        ${item.tip ? `<p class="dossier-tip">${esc(item.tip)}</p>` : ''}</div></li>`).join('')}</ol></section>`;
}

function speakerCard(speaker) {
  const questions = speaker.questions.map(question => `<li>${esc(question)}</li>`).join('');
  return `<article class="card dossier-speaker">
    <div class="dossier-speaker-head"><div><h3>${esc(speaker.name)}</h3><p class="facts">${esc([speaker.title, speaker.org].filter(Boolean).join(' · ') || 'Role not listed')}</p></div>
      <div class="tags"><span class="pill muted">${esc(speaker.role || 'Speaker')}</span><span class="pill dossier-fit-pill ${fitClass[speaker.fit]}">${esc(speaker.fit)} relevance</span></div></div>
    ${speaker.session ? `<p class="dossier-session"><span>Speaking in</span>${esc(speaker.session)}</p>` : ''}
    <p><strong>Why talk to them.</strong> ${esc(speaker.why)}</p>
    <p class="facts">${esc(speaker.approach)}</p>
    <h4>Questions you could ask</h4><ol class="dossier-questions">${questions}</ol>
    ${copyButton('Copy these questions', speaker.questions.join('\n'))}
  </article>`;
}

function speakers(dossier) {
  const {event, speakers: all} = dossier;
  const note = event.speakersNote ? `<p class="facts dossier-note">${esc(event.speakersNote)}</p>` : '';
  if (!all.length) {
    return `<section aria-labelledby="dossierSpeakers"><div class="section-heading"><div><p class="eyebrow">SPEAKERS</p><h2 id="dossierSpeakers">No speakers named yet</h2></div></div>${note}
      <div class="panel"><h3>Questions for anyone you meet</h3><ol class="dossier-questions">${dossier.generalQuestions.map(question => `<li>${esc(question)}</li>`).join('')}</ol>
      ${copyButton('Copy these questions', dossier.generalQuestions.join('\n'))}</div></section>`;
  }
  return `<section aria-labelledby="dossierSpeakers"><div class="section-heading"><div><p class="eyebrow">SPEAKERS · MOST RELEVANT FIRST</p><h2 id="dossierSpeakers">Who is speaking, and what to ask</h2></div></div>${note}
    ${dossier.topQuestions.length ? `<div class="panel dossier-top"><h3>If you only get one question each</h3><ul>${dossier.topQuestions.map(item => `<li><strong>${esc(item.to)}:</strong> ${esc(item.question)}</li>`).join('')}</ul></div>` : ''}
    <div class="dossier-speakers">${all.map(speakerCard).join('')}</div>
    <details class="panel dossier-general"><summary>Questions for other attendees</summary><ol class="dossier-questions">${dossier.generalQuestions.map(question => `<li>${esc(question)}</li>`).join('')}</ol></details></section>`;
}

function preparation(dossier) {
  const column = (title, items) => `<div class="panel"><h3>${title}</h3><ul class="dossier-check">${items.map(item => `<li>${esc(item)}</li>`).join('')}</ul></div>`;
  return `<section aria-labelledby="dossierPrep"><div class="section-heading"><div><p class="eyebrow">PREPARATION</p><h2 id="dossierPrep">Before, during and after</h2></div>
      ${dossier.upcoming ? '<button type="button" class="btn outline" data-action="dossier-tasks">Add 3 prep tasks to To-do</button>' : ''}</div>
    <div class="panel dossier-intro"><p class="eyebrow">YOUR 20-SECOND INTRODUCTION</p><p class="dossier-quote">${esc(dossier.introduction)}</p>${copyButton('Copy introduction', dossier.introduction)}</div>
    <div class="grid-3 dossier-steps">${column('Before', dossier.checklist.before)}${column('On the day', dossier.checklist.during)}${column('Afterwards', dossier.checklist.after)}</div></section>`;
}

// After the event: the people the student recorded meeting there. `met` is null on builds
// without own contacts, which leaves the section out.
function followUp(dossier, met) {
  if (!met) return '';
  const rows = met.map(person => `<li class="dossier-met"><div><strong>${esc(person.name)}</strong><p class="facts">${esc([person.title, person.company].filter(Boolean).join(' · '))}${person.notes ? ` · ${esc(person.notes)}` : ''}</p></div>
    <div class="dossier-met-actions"><button type="button" class="text-button" data-action="person" data-id="${esc(person.id)}">Open contact</button>
      <button type="button" class="text-button" data-action="dossier-thanks" data-id="${esc(person.id)}">Add thank-you to To-do</button></div></li>`).join('');
  return `<section aria-labelledby="dossierMet"><div class="section-heading"><div><p class="eyebrow">AFTER THE EVENT</p><h2 id="dossierMet">Who did you meet?</h2></div>
      <button type="button" class="btn outline" data-action="dossier-met">Add someone you met</button></div>
    ${met.length ? `<ul class="panel dossier-met-list">${rows}</ul>` : `<p class="facts dossier-note">${dossier.upcoming ? 'Come back after the event and add the people you spoke to.' : 'Add the people you spoke to while you still remember the conversation.'} They join your contacts and your network map, and you can add a thank-you to your To-do list.</p>`}</section>`;
}

// saved: whether the event is in My progress. Custom events can be removed.
export function renderDossier(dossier, {saved = false, met = null} = {}) {
  const {event} = dossier;
  const source = safeUrl(event.sourceUrl), page = safeUrl(event.url);
  const checked = event.lastChecked ? `Details checked ${day(event.lastChecked)}.` : 'You entered these details yourself.';
  return `<div class="dossier" id="eventDossier" data-id="${esc(event.id)}">
    <button type="button" class="text-button dossier-back" data-action="dossier-close">← All events</button>
    <header class="dossier-head"><div><p class="eyebrow">EVENT DOSSIER · ${esc((event.format || 'Event').toUpperCase())}${dossier.upcoming ? '' : ' · PAST EVENT'}</p>
      <h2 tabindex="-1" id="dossierTitle">${esc(event.title)}</h2>${event.company ? `<p class="subtitle">${esc(event.company)}</p>` : ''}</div>
      <div class="dossier-actions">
        <button type="button" class="btn outline" data-action="save" data-id="${esc(event.id)}" data-type="event" aria-pressed="${saved}">${saved ? 'Saved to my progress' : 'Save event'}</button>
        <button type="button" class="btn outline" data-action="dossier-print">Print</button>
        <button type="button" class="btn outline" data-action="network-plan">Networking plan · A4</button>
        ${page ? `<a class="btn" href="${esc(page)}" target="_blank" rel="noopener noreferrer">Organiser’s page ↗</a>` : ''}
      </div></header>
    ${event.description ? `<p class="dossier-summary">${esc(event.description)}</p>` : ''}
    ${facts(event)}
    <div class="notice amber"><span>${esc(event.caution || 'Check the details with the organiser.')} ${esc(checked)} Saving or opening a dossier does not register you.</span></div>
    ${relevance(dossier)}${timeline(dossier)}${speakers(dossier)}${preparation(dossier)}${followUp(dossier, met)}
    <footer class="dossier-foot"><p class="facts">Questions and relevance notes are written by fixed rules from the event details and your profile. No AI service is called and nothing is sent anywhere.
      ${source ? `<a class="source-link" href="${esc(source)}" target="_blank" rel="noopener noreferrer">Source for this event ↗</a>` : ''}</p>
      ${event.custom ? `<button type="button" class="text-button" data-action="dossier-remove" data-id="${esc(event.id)}">Remove this event</button>` : ''}</footer>
  </div>`;
}

// Entry point shown above the event list.
export const dossierStart = () => `<section class="panel dossier-start"><div><p class="eyebrow">EVENT DOSSIER</p><h3>Walk in prepared.</h3>
  <p class="facts">Open a dossier for any event below to see the itinerary, who is speaking, what to ask them and why it matters for your goals. Going to something else? Paste its details and get the same briefing.</p></div>
  <button type="button" class="btn" data-action="dossier-paste">Add an event</button></section>`;

export const pasteForm = (source = '') => `<form id="eventPasteForm"><p>Copy the text of the event page (title, date, agenda and speakers) and paste it here. It is read on this device only.</p>
  <label class="facts" for="eventSource">Event details</label>
  <textarea id="eventSource" name="source" class="draft-area dossier-source" maxlength="20000" required placeholder="OC Product &amp; Data Night&#10;Thursday, March 4, 2027&#10;6:00 PM - 8:30 PM&#10;Location: The Cove at UCI&#10;&#10;Agenda&#10;6:00 PM - Doors and networking&#10;6:30 PM - Fireside chat (Jane Doe, John Smith)&#10;&#10;Speakers&#10;Jane Doe, VP of Product, Acme Analytics">${esc(source)}</textarea>
  <div class="form-actions"><button type="button" class="btn outline" data-action="close">Cancel</button><button class="btn">Read the details</button></div></form>`;

const field = (label, name, value, extra = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`;
export function reviewForm({event, missing}, error = '') {
  const gaps = missing.length ? `<div class="notice amber"><span>Could not find ${esc(missing.join(', ').replace(/, ([^,]*)$/, ' or $1'))}. Add what you know below; the rest can stay empty.</span></div>` : '<p class="facts">Check what was read, correct anything that is wrong, then build the dossier.</p>';
  return `<form id="eventReviewForm">${gaps}
    <p id="eventReviewError" class="cap-error" role="alert"${error ? '' : ' hidden'}>${esc(error)}</p>
    <div class="form-grid">${field('Event title', 'title', event.title, 'required maxlength="140"')}${field('Date', 'date', event.date, 'required placeholder="2027-02-18 or 18 February 2027"')}
      ${field('Time', 'time', event.time, 'maxlength="60"')}${field('Organiser', 'organiser', event.company, 'maxlength="100"')}
      ${field('Venue', 'venue', event.venue, 'maxlength="160"')}${field('Cost', 'price', event.price, 'maxlength="140"')}</div>
    ${field('Event page link', 'url', event.url, 'type="url" placeholder="https://"')}
    <label>What it is about<textarea name="description" class="draft-area" maxlength="600">${esc(event.description)}</textarea></label>
    <label>Agenda, one line each: time then title<textarea name="agenda" class="draft-area" maxlength="6000" placeholder="6:30 PM - Fireside chat (Jane Doe, John Smith)">${esc(agendaToText(event.agenda))}</textarea></label>
    <label>Speakers, one per line: name, title, organisation<textarea name="speakers" class="draft-area" maxlength="6000" placeholder="Jane Doe, VP of Product, Acme Analytics">${esc(speakersToText(event.speakers))}</textarea></label>
    <div class="form-actions"><button type="button" class="btn outline" data-action="dossier-paste">Back</button><button class="btn">Build my dossier</button></div></form>`;
}

// Small card for the home page pointing at the best-matching upcoming event.
export function eventTeaser(dossier) {
  if (!dossier) return '';
  const {event, relevance: fit} = dossier;
  return `<section class="panel dossier-teaser"><div><p class="eyebrow">NEXT EVENT WORTH YOUR TIME</p><h3>${esc(event.title)}</h3>
    <p class="facts">${esc(when(event))} · ${esc(event.city || event.venue || '')} · <span class="pill dossier-fit-pill ${fitClass[fit.label]}">${esc(fit.label)}</span></p>
    ${fit.reasons[0] ? `<p class="facts">${esc(fit.reasons[0])}</p>` : ''}</div>
    <button type="button" class="btn outline" data-action="event-dossier" data-id="${esc(event.id)}">Open dossier</button></section>`;
}
