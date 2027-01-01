import test from 'node:test';
import assert from 'node:assert/strict';
import {forYou} from '../dist/for-you.mjs';
import {taskWidget} from '../dist/tasks-view.mjs';
import {jobCounts, progressStages} from '../dist/progress.mjs';
import {stations} from '../dist/atlas-instruments.mjs';

const profile = {name:'Alex Rivera', skills:['Marketing'], goal:'Start in marketing', focus:'Marketing & growth'};
function render(overrides = {}) {
  return forYou({
    profile, customer:profile, leads:{}, tasks:taskWidget([]), people:[], meetingCount:0,
    event:'', style:'', icon:()=>'', avatar:()=>'',
    ...overrides
  });
}

test('For you sends a new customer to searchable jobs and keeps the demo on its own examples', () => {
  const customer = render();
  assert.match(customer, /<h1>Your job search<\/h1>/);
  assert.match(customer, /Start in marketing/);
  assert.match(customer, /Marketing &amp; growth/);
  assert.ok(customer.indexOf('Browse jobs') < customer.indexOf('Career goal'));
  assert.doesNotMatch(customer, /Good morning|Welcome back/);
  assert.match(customer, /data-view="jobs" data-tab="feed">Browse jobs/);
  assert.match(customer, /data-view="jobs">My matches/);
  assert.doesNotMatch(customer, /Anduril|data-action="company-open"/);
  const demo = render({customer:null});
  assert.match(demo, /data-view="jobs" data-tab="jobs">Explore roles/);
  assert.doesNotMatch(demo, /data-action="coach"|data-tab="feed"/);
});

test('the decorative ridge is beside the progress action, outside the statistics', () => {
  for (const html of [render(), render({customer:null})]) {
    assert.match(html, /<\/dl>\s*<div class="fy-actions">\s*<button[^>]*data-view="progress">View progress[^]*?<\/button>\s*<img class="fy-ridge" src="\/for-you-ridge.svg" alt=""/);
  }
});

test('all three roles in the dated archive have their own expandable skill comparison', () => {
  const archive = ['Marketing Data Analyst', 'Assistant Brand Manager', 'Coordinator'].map((title,i)=>({
    id:'archive-'+i, title, company:'Studio', city:'Irvine', tags:['Marketing']
  }));
  const html = render({customer:null, archive});
  assert.doesNotMatch(render({archive}), /Archived matches|Snapshot · Nov 2026|Assistant Brand Manager/);
  assert.match(html, /Snapshot · Nov 2026/);
  for (const role of archive) assert.ok(html.includes(role.title));
  assert.equal(html.match(/data-action="job"/g).length, 3);
  assert.equal(html.match(/class="role-skills"/g).length, 3);
  for (const role of archive) assert.ok(html.includes(`data-skill-job="${role.id}"`));
});

test('the task widget shows one actionable task in To-do order and yields when finished', () => {
  const tasks = [
    {id:'later', due:'2099-01-02', title:'Later', priority:'High'},
    {id:'first', due:'2001-01-01', title:'Follow up <today>', priority:'Medium'},
    {id:'done', due:'2000-01-01', title:'Already done', priority:'High', completed:true}
  ];
  const html = taskWidget(tasks);
  assert.match(html, /data-task-toggle="first"/);
  assert.match(html, /Follow up &lt;today&gt;/);
  assert.match(html, /Overdue/);
  assert.doesNotMatch(html, /Later|Already done/);
  assert.match(taskWidget([tasks[2]]), /class="task-widget" hidden/);
});

test('saved jobs and reminders are escaped and profile reminders are respected', () => {
  const recent = {title:'Analyst <a>', company:'A & B'};
  assert.match(render({recent}), /Analyst &lt;a&gt;/);
  assert.match(render({recent}), /A &amp; B/);
  assert.doesNotMatch(render({recent}), /Start in marketing/);
  const reminder = render({recent, customer:{nextStep:'Check <dates>'},profile:{name:'<img> Rivera'}});
  assert.match(reminder, /Check &lt;dates&gt;/);
  assert.doesNotMatch(reminder, /<img>|Analyst/);
});

test('matches give the search context without hiding the main job actions', () => {
  const html = render({profile:{roles:'Sales <lead>',location:'A & B'},recent:{title:'Analyst',company:'Studio'}});
  assert.match(html, /aria-description="Sales &lt;lead&gt; · A &amp; B"/);
  assert.match(html, /My matches/);
  assert.match(html, /Browse jobs/);
  assert.doesNotMatch(html, /<lead>/);
});

test('navigation and progress include both live postings and research roles', () => {
  const leads = {
    'posting:live': {type:'job', application:'Interviewing'},
    archive: {type:'job', application:'Applied'},
    person: {type:'person'}, event: {type:'event'}
  };
  const data = stations({profile,leads}, new Map(progressStages.map(stage=>[stage,[]])));
  assert.equal(data[1].brief,'2 saved');
  assert.equal(data[2].brief,'1 saved');
  const counts = jobCounts(leads);
  assert.equal(counts.jobs.length, 2);
  assert.equal(counts.active.length, 2);
  assert.equal(counts.interviews, 1);
  assert.deepEqual([...render({leads}).matchAll(/<dd>(\d+)<\/dd>/g)].map(m=>m[1]), ['2','2','1']);
});

test('Explore more gives the style and optional event their own collapsed sections', () => {
  const html = render({style:'<p>Style info</p>', event:'<p>Event info</p>'});
  assert.ok(html.includes('<details><summary class="fy-styles">Career Styles</summary><p>Style info</p></details>'));
  assert.ok(html.includes('<details><summary class="fy-events">Recommended event</summary><p>Event info</p></details>'));
  assert.ok(render().includes('<summary class="fy-people">People to meet</summary>'));
  assert.doesNotMatch(render(), /Recommended event/);
});

test('signed-in home opens event dossiers, escapes personal details and links to the list', () => {
  const upcoming = [{id:'my-event-1', title:'R&D <panel>', date:'2027-03-31',endDate:'2027-04-02',
    venue:'A & B',time:'09:00'}];
  const html = render({upcoming});
  assert.match(html, /Upcoming events/);
  assert.match(html, /data-action="event-dossier" data-id="my-event-1"/);
  assert.match(html, /R&amp;D &lt;panel&gt;/);
  assert.match(html, /Until 2 Apr 2027 · A &amp; B · 09:00/);
  assert.match(html, /datetime="2027-03-31"/);
  assert.doesNotMatch(render({customer:null,upcoming}), /fy-upcoming/);
  assert.match(render(), /No upcoming events yet/);
  for (const page of [html,render()]) assert.match(page, /data-view="network" data-tab="events">View all events/);
});
