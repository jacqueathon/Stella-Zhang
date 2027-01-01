// Joins the career style questionnaire to the event dossiers. The target industries and
// roles from the profile or legacy About you answers, and the kinds of work their answers fit best, feed
// the same rule-based relevance score the dossiers already use. No AI service is called.
import {escapeHtml as esc} from './core.mjs';
import {scoreStyle, matchFamilies, styleQuestions} from './career-style.mjs';
import {eventRelevance, configureDossier} from './event-dossier.mjs';

const text = value => String(value ?? '').trim();
const list = value => Array.isArray(value) ? value.map(text).filter(Boolean) : text(value).split(/[,;\n]/).map(part => part.trim()).filter(Boolean);
const unique = items => [...new Map(items.map(item => [item.toLowerCase(), item])).values()];
const finished = style => Boolean(style) && styleQuestions.every(question => style.answers?.[question.id]);

// The three kinds of work the answers fit best, or none until all questions are answered.
export function styleFits(profile = {}, style = null) {
  if (!finished(style)) return [];
  return matchFamilies(scoreStyle(style.answers), profile, style.about || {}).slice(0, 3)
    .map(item => ({name: item.name, hint: [item.name, ...(item.focuses || [])].join(' ')}));
}

// The profile used to judge events. The saved profile is never changed.
export function eventProfile(profile = {}, style = null) {
  if (!style) return profile;
  const about = style.about || {};
  return {
    ...profile,
    industries: unique([...list(profile.industries), ...list(about.industries), ...list(about.otherIndustry)]),
    roles: unique([...list(profile.roles), ...list(about.roles)]),
    styleFits: styleFits(profile, style),
  };
}

// Every dossier built from now on is judged with the widened profile. readStyle returns
// the stored questionnaire state at the moment a dossier is built.
export function linkStyleToEvents(readStyle) {
  configureDossier({profile: profile => eventProfile(profile, readStyle?.() || null)});
}

// Upcoming events worth a look for this student, best first.
export function eventPicks(events, profile, style, today, limit = 2) {
  const judged = eventProfile(profile, style);
  return (events || []).filter(event => (event.endDate || event.date) >= today)
    .map(event => ({event, relevance: eventRelevance(event, judged)}))
    .filter(pick => pick.relevance.score >= 30)
    .sort((a, b) => b.relevance.score - a.relevance.score || a.event.date.localeCompare(b.event.date))
    .slice(0, limit);
}

const day = value => {
  const [year, month, date] = String(value).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
};

// Section for the questionnaire results: where to meet people who do this kind of work.
export function eventPicksSection(picks) {
  if (!picks?.length) {
    return `<section class="style-events"><h3>Where to meet people who do this work</h3>
      <p class="facts">No upcoming event in the list fits these results yet. Open Network → Events and choose Add an event to paste one you have found.</p></section>`;
  }
  return `<section class="style-events"><h3>Where to meet people who do this work</h3>
    <p class="facts">Upcoming events ranked with your profile and your closest kinds of work. Check each source before you plan around it.</p>
    <div class="style-event-list">${picks.map(({event, relevance}) => `<article class="style-event">
      <div><strong>${esc(event.title)}</strong>
        <p class="facts">${esc(day(event.date))} · ${esc(event.city || event.venue || 'Place to be confirmed')} · ${esc(relevance.label)} (${relevance.score})</p>
        ${relevance.reasons[0] ? `<p class="facts">${esc(relevance.reasons[0])}</p>` : ''}</div>
      <button type="button" class="btn outline" data-action="event-dossier" data-id="${esc(event.id)}">Open dossier</button></article>`).join('')}</div></section>`;
}
