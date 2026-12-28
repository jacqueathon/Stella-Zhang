import {escapeHtml as esc} from './core.mjs';
import {plate, skillProfile} from './atlas-plate.mjs';

// A compact profile of the same ordered tags as the full terrain. A missing
// match stays level, including when the profile lists no skills.
function preview(tags) {
  const step = 96 / tags.length;
  const lines = Array.from({length:6}, (_, i) => {
    const base = 22 + i * 1.6;
    const top = base - (20 - i * 2);
    const path = tags.map(({matched}, index) => {
      const x = index * step;
      if (!matched) return `H${x+step}`;
      return `C${x+step*.3} ${base} ${x+step*.3} ${top} ${x+step/2} ${top}S${x+step*.7} ${base} ${x+step} ${base}`;
    }).join('');
    return `<path d="M0 ${base}${path}" opacity="${(1-i*.11).toFixed(2)}"/>`;
  }).join('');
  const markers = tags.map(({matched},i)=>matched ? '' :
    `<circle cx="${(i+.5)*step}" cy="22" r="2.2" fill="white"/>`).join('');
  const view = tags.some(t=>t.matched) ? '0 0 96 32' : '0 9 96 32';
  return `<svg class="role-preview" aria-hidden="true" viewBox="${view}" fill="none" stroke="currentColor" stroke-width="1.5">${lines}${markers}</svg>`;
}

export function archivedSkills(job, profile) {
  const tags = skillProfile(job, profile);
  if (!tags.length) return '<p class="role-no-skills">No skills were tagged in this archive entry.</p>';
  const count = tags.filter(t=>t.matched).length;
  const role = esc(job.title + ' at ' + job.company);
  const total = count + ' of ' + tags.length;
  const keys = tags.map(({label, matched}, i) => {
    const status = matched ? 'On your profile' : 'Not on your profile';
    const caption = esc(label + ' · ' + status);
    return `<button type="button" class="${matched?'ridge':'flat'}" data-skill="${i}"
      aria-pressed="false" aria-label="${caption}" data-caption="${caption}">
      <span aria-hidden="true">${matched?'✓':'–'}</span>${esc(label)}
    </button>`;
  }).join('');
  return `<details class="role-skills" data-skill-job="${esc(job.id)}">
    <summary aria-label="Compare skills for ${role}. ${total} skills on your profile">
      ${preview(tags)}
      <span class="role-prompt">Compare skills</span>
      <span class="role-count">${total} matched</span>
      <svg class="role-caret" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
    </summary>
    <figure class="feature-map" aria-label="Skill graph for ${role}">
      <figcaption>${count?'Peaks show skills on your profile.':'None of these skills are on your profile yet.'}</figcaption>
      <div class="skill-plot"></div>
      <div class="map-key" role="group" aria-label="Inspect a skill">${keys}</div>
      <p class="sample-caption" aria-live="polite">Select a skill to highlight it.</p>
    </figure>
  </details>`;
}

// Render the detailed SVG only when its disclosure opens. Keep selection
// local to the figure and reuse the chart if it is closed and opened again.
export function mountSkillGraph(event) {
  const details = event.target;
  if (!details.open || !details.classList.contains('role-skills')) return;
  const plot = details.querySelector('.skill-plot');
  if (plot.childElementCount) return;
  const tags = Array.from(details.querySelectorAll('[data-skill]'), key => ({
    matched:key.classList.contains('ridge')
  }));
  plot.innerHTML = plate(tags);
  if (!tags.some(t=>t.matched)) plot.querySelector('.terrain').setAttribute('viewBox','0 174 550 96');
}
