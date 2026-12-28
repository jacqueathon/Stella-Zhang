import {progressStages, jobCounts} from './progress.mjs';

// Stable destination icons stay recognizable even when a workspace is empty.
// Live workspace counts are presented separately from the icons.
const symbols = [
  '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12c5 3 13 3 18 0M10 13v3h4v-3"/>',
  '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 4v2"/>',
  '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m7 8 1 1 2-2m-3 8 1 1 2-2M13 8h4M13 15h4"/>',
  '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16M5.5 8h1M11.5 8h1M11.5 12h1M17.5 8h1"/>',
  '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'
];

export function stations(state, visibleStages) {
  const leads = state.leads, tasks = state.tasks || [];
  const done = tasks.filter(task => task.completed).length;
  const stages = progressStages.map(stage => visibleStages.get(stage)?.length || 0);
  const savedPeople = Object.values(leads).filter(lead => lead.type === 'person').length;
  const savedJobs = jobCounts(leads).jobs.length;
  const total = stages.reduce((sum, count) => sum + count, 0);
  const values = [
    ['Your overview', 'Suggested roles, people and your next steps'],
    [savedJobs + ' saved', savedJobs + (savedJobs === 1 ? ' saved job' : ' saved jobs')],
    [savedPeople + ' saved', savedPeople + (savedPeople === 1 ? ' saved contact' : ' saved contacts')],
    [(tasks.length - done) + ' open', done + ' completed of ' + tasks.length + ' tasks'],
    [total + (total === 1 ? ' lead' : ' leads'), progressStages.map((stage, i) => stage + ': ' + stages[i]).join(', ')],
    [state.profile.skills.length + ' skills', 'Your background, skills and career goals']
  ];
  return values.map(([brief, detail], index) => ({
    brief, detail,
    figure: '<svg class="instrument" aria-hidden="true" viewBox="0 0 24 24">' + symbols[index] + '</svg>'
  }));
}
