import {escapeHtml as esc} from './core.mjs';
import {jobCounts} from './progress.mjs';
import {companyLogo} from './company-logos.mjs';
import {archivedSkills} from './archived-skills.mjs';

function searchFocus(profile, customer, recent, icon) {
  const reminder = customer?.nextStep?.trim();
  const saved = recent && !reminder;
  const goal = profile.goal?.trim();
  const title = reminder || recent?.title || goal || profile.focus || 'Explore roles';
  const description = saved ? recent.company : [profile.focus, profile.location]
    .filter(text=>text && text !== title).join(' · ');
  const label = reminder ? 'Next step' : saved ? 'Recently saved' : goal ? 'Career goal' : 'Career focus';
  return `<div class="fy-default">
    <p class="fy-label">${label}</p>
    <h2>${esc(title)}</h2>
    ${description ? `<p class="fy-description">${esc(description)}</p>` : ''}
    <div class="fy-actions">
      ${saved
        ? `<button type="button" ${customer&&recent.id?`data-action="open-saved" data-id="${esc(recent.id)}"`:'data-action="nav" data-view="progress"'}>${customer&&recent.id?'View saved job':'Review saved jobs'} ${icon('arrow')}</button>`
        : `<button type="button" data-action="nav" data-view="profile">${reminder?'Edit next step':'Edit profile'} ${icon('arrow')}</button>`}
    </div>
  </div>`;
}

const month = new Intl.DateTimeFormat('en-GB', {month:'short', timeZone:'UTC'});
const fullDate = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});

function calendar(events, icon) {
  return `<section class="fy-upcoming" aria-labelledby="fy-calendar-heading">
    <div class="fy-line">
      <h2 id="fy-calendar-heading">Upcoming events</h2>
      <button type="button" data-action="nav" data-view="network" data-tab="events">View all events ${icon('arrow')}</button>
    </div>
    ${events.length ? events.map(event => {
      const start = new Date(event.date);
      const range = event.endDate && event.endDate !== event.date
        ? 'Until ' + fullDate.format(new Date(event.endDate)) : '';
      const details = [range, event.city || event.venue, event.time].filter(Boolean).join(' · ');
      return `<button type="button" class="fy-row" data-action="event-dossier" data-id="${esc(event.id)}">
        <time datetime="${esc(event.date)}" aria-label="${fullDate.format(start)}">
          <span>${month.format(start)}</span>${esc(event.date.slice(-2))}
        </time>
        <span>${esc(event.title)}${details ? `<small>${esc(details)}</small>` : ''}</span>
        ${icon('chevron')}
      </button>`;
    }).join('') : '<p class="fy-caption">No upcoming events yet. Open Events to add one of your own.</p>'}
  </section>`;
}

function research(archive, profile, icon) {
  if (!archive.length) return '';
  return `<section class="home-jobs">
    <div class="fy-line"><h2>Archived matches</h2>
      <button type="button" data-action="nav" data-view="jobs" data-tab="jobs">View all roles ${icon('arrow')}</button>
    </div>
    <p class="fy-caption">Snapshot · Nov 2026</p>
    ${archive.map((job,i)=>`<article class="card">
      <h3><button type="button" class="fy-row" data-action="job" data-id="${esc(job.id)}">
        ${companyLogo(job.company)}
        <span>${esc(job.title)}<small>${esc(job.company)} · ${esc(job.city)}</small></span>${icon('chevron')}
      </button></h3>
      ${i===0 && job.reasons?.[0] ? `<p class="fy-caption fy-reason">${esc(job.reasons[0])}</p>` : ''}
      ${archivedSkills(job,profile)}
    </article>`).join('')}
  </section>`;
}

export function forYou({profile, customer, recent, leads, tasks, people, meetingCount,
  style, event, upcoming = [], archive = [], icon, avatar}) {
  const counts = jobCounts(leads);
  const stats = customer
    ? [[counts.jobs.length, 'Saved jobs'], [counts.active.length, 'Applications'], [counts.interviews, 'Interviews']]
    : [[counts.jobs.length, 'Saved jobs'], [Object.values(leads).filter(x=>x.type==='person').length, 'People saved'], [meetingCount, 'Plans']];
  const actions = customer ? [
    ['target', 'Plan my next steps', 'Choose a practice task for a role.', 'data-action="coach" data-tool="plan"'],
    ['layers', 'Explore career paths', 'Compare roles and the skills they use.', 'data-action="coach" data-tool="paths"'],
    ['people', 'Find people', 'Search by name, company or location.', 'data-action="nav" data-view="network" data-tab="people"']
  ] : [
    ['check', 'Open to-do list', 'Review tasks and deadlines.', 'data-action="nav" data-view="tasks"'],
    ['layers', 'Explore company insights', 'Research employers by industry.', 'data-action="atlas"'],
    ['people', 'Find people', 'Search by name, company or location.', 'data-action="nav" data-view="network" data-tab="people"']
  ];
  const criteria = [profile.roles || profile.focus, profile.location].filter(Boolean).join(' · ');
  return `<div class="fy">
    <header class="fy-heading">
      <h1>Your job search</h1>
      <div class="fy-actions">
        ${customer ? `<button type="button" class="fy-match" aria-description="${esc(criteria)}" data-action="nav" data-view="jobs">My matches${criteria ? `<span aria-hidden="true">${esc(criteria)}</span>` : ''}</button>
        <button type="button" class="fy-primary" data-action="nav" data-view="jobs" data-tab="feed">${icon('search')}Browse jobs</button>`
        : '<button type="button" class="fy-primary" data-action="nav" data-view="jobs" data-tab="jobs">Explore roles</button>'}
      </div>
    </header>
    <div class="fy-overview">
      <section class="fy-feature" aria-label="Your next step">
        ${tasks}
        ${searchFocus(profile, customer, recent, icon)}
      </section>
      <section class="fy-progress">
        <h2 class="fy-label">Progress</h2>
        <dl class="fy-stats">${stats.map(([value, label])=>`
          <div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}
        </dl>
        <div class="fy-actions">
          <button type="button" data-action="nav" data-view="progress">View progress ${icon('arrow')}</button>
          <img class="fy-ridge" src="/for-you-ridge.svg" alt="" width="720" height="184">
        </div>
      </section>
    </div>
    <div class="fy-panels">
      <section class="fy-shortcuts">
        <h2>Career tools</h2>
        ${actions.map(([glyph, label, hint, attributes])=>`<button type="button" class="fy-row" ${attributes} aria-label="${label}" aria-describedby="fy-${glyph}">
          ${icon(glyph)}<span>${label}<small id="fy-${glyph}">${hint}</small></span>${icon('chevron')}
        </button>`).join('')}
      </section>
      ${customer ? calendar(upcoming, icon) : research(archive, profile, icon)}
      <section class="fy-more">
        <h2>Explore more</h2>
        <details><summary class="fy-styles">${icon('user')}Career Styles${icon('chevron')}</summary>${style}</details>
        ${event ? `<details><summary class="fy-events">${icon('calendar')}${customer?'Recommended event':'Upcoming Events'}${icon('chevron')}</summary>${event}</details>` : ''}
        <details><summary class="fy-people">${icon('people')}People to meet${icon('chevron')}</summary>
          ${people.map(person=>`<button class="fy-row" type="button" data-action="person" data-id="${esc(person.id)}">
            ${avatar(person)}<span>${esc(person.name)}<small>${esc(person.company)} · ${esc(person.city)}</small></span>${icon('arrow')}
          </button>`).join('')}
          <button class="text-button" type="button" data-action="nav" data-view="network" data-tab="people">Your network ${icon('arrow')}</button>
        </details>
      </section>
    </div>
  </div>`;
}
