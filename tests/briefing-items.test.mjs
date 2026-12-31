import test from 'node:test';
import assert from 'node:assert/strict';
import {extraBriefs} from '../dist/briefing-items.mjs';
import {snapshotLabel} from '../dist/briefing-player.mjs';
import {localDay} from '../dist/tasks.mjs';

const now=Date.parse('2026-12-30T19:25:00Z');
const today=localDay(new Date(now));
const context={profile:{focus:'Marketing & growth'},matches:[],leads:{},tasks:[]};
const row=(title,employer,observed='2026-12-30T19:00:00Z')=>({title,employer,observed});

test('five distinct actions are available without private or market evidence',()=>{
  const cards=extraBriefs(context,[],[],now);
  assert.equal(cards.length,5);
  assert.equal(new Set(cards.map(card=>card.match(/<strong>(.*?)<\/strong>/)[1])).size,5);
  for(const card of cards){
    assert.match(card,/^<li><div><strong>.+<\/strong><small>.+<\/small><\/div><button type="button" data-action="[^"]+".*<\/button><\/li>$/);
    assert.doesNotMatch(card,/\b0\b|live now|published|undefined|Invalid Date/i);
  }
});

test('title counts stay within one recent feed and favour the profile field without exporting it',()=>{
  const rows=[row('Marketing analyst','Sample A'),row('Software Engineer','Sample B'),row('Engineer','Sample B'),
    row('Stale','Old','2026-12-27'),row('Former','Other','2026-12-31')];
  const [mix,spread]=extraBriefs({...context,matches:[{company:'Board only',title:'Analyst',checked:rows[0].observed}]},rows,[],now);
  assert.match(mix,/<strong>Sample A listed “Marketing analyst”<\/strong>/);
  assert.match(mix,/Based on job titles, 1 of 3 local listings falls under Marketing/);
  assert.match(mix,/data-company="Sample A" data-keywords="Marketing analyst"/);
  assert.match(spread,/The sample covers 2 employers/);
  assert.match(spread,/Sample B accounts for 2 of the 3 local listings reviewed/);
  assert.match(spread,/30 Dec 2026 UTC/);
  assert.doesNotMatch(mix+spread,/Board only|Stale|Former|growth/);
  assert.doesNotMatch(mix+spread,/new vacancy|just listed|today|new role|published/i);
});

test('demo examples stay archived, and old board matches cannot masquerade as fresh listings',()=>{
  const job={company:'Sample',title:'Marketing Associate',checked:'2024-12-20'};
  const ctx={...context,matches:[job]};
  const preview=extraBriefs({...ctx,demo:true},[row('Analyst','Private')],[],now).join('');
  assert.match(preview,/1 archived listing/);
  assert.match(preview,/The archive includes “Marketing Associate” at Sample/);
  assert.doesNotMatch(preview,/Private|latest check|local listing|Sample listed/i);
  assert.doesNotMatch(extraBriefs(ctx,[],[],now).join(''),/matched listing|latest check|Marketing Associate/i);
});

test('a single employer and several matching titles stay scoped to the sample',()=>{
  const matches=['Marketing Associate','Brand Manager'].map(title=>({title,company:'Example',checked:'2026-12-30T10:00Z'}));
  const [mix,spread]=extraBriefs({...context,matches},[],[],now);
  assert.match(mix,/2 of 2 matched listings fall under Marketing/);
  assert.match(spread,/Example is the only employer in this sample.*2 matched listings/);
  assert.doesNotMatch(spread,/of 2|hiring|today|newly/i);
});

test('application and task updates use the dashboard definitions and no private notes or titles',()=>{
  const leads={a:{type:'job',application:'Interviewing',notes:'Private'},b:{type:'job',application:'Rejected'},
    c:{type:'job',application:'Applied'},d:{type:'person',application:'Applied'}};
  const tasks=[{title:'Private',due:today},{due:'2026-01-01'},{due:today,completed:true}];
  const cards=extraBriefs({...context,leads,tasks},[],[],now);
  assert.match(cards[2],/2 active applications.*1 application is at the interview stage.*data-view="progress"/);
  assert.match(cards[3],/1 task is overdue.*1 other task is due today.*data-view="tasks"/);
  assert.doesNotMatch(cards.join(''),/Private/);
});

test('undated tasks cannot break the briefing or displace an upcoming deadline',()=>{
  const tasks=[{due:''},{completed:false},{due:'2026-12-29',completed:true}];
  assert.match(extraBriefs({...context,tasks},[],[],now)[3],/no deadlines/);
  tasks.push({due:'2027-01-07'});
  assert.match(extraBriefs({...context,tasks},[],[],now)[3],/7 Jan 2027/);
});

test('the next deadline excludes completed tasks and keeps dates in calendar order',()=>{
  const tasks=[{due:'2027-03-31'},{due:'2027-01-05'},{due:'2027-01-01',completed:true}];
  const deadline=extraBriefs({...context,tasks},[],[],now)[3];
  assert.match(deadline,/Your next deadline is 5 Jan 2027.*2 open tasks/);
  assert.doesNotMatch(deadline,/overdue|today/);
});

test('event link belongs to a current dossier and expired events are replaced by a preparation prompt',()=>{
  const event={title:'Careers <panel>',date:'2027-01-12',id:'event" onclick="bad'};
  const slot=extraBriefs({...context,event},[],[],now)[4];
  assert.match(slot,/Careers &lt;panel&gt; is scheduled for 12 Jan 2027.*data-action="event-dossier" data-id="event&quot;/);
  assert.doesNotMatch(slot,/<panel>|" onclick=/);
  assert.match(extraBriefs({...context,event},[],[],Date.parse('2027-01-18'))[4],/Company Insights/);
});

test('names and title attributes cannot inject code and clipping preserves intact characters',()=>{
  const title='Marketing '+'X'.repeat(89)+'🐍';
  const cards=extraBriefs(context,[row(title,'A "firm" <script>')],[],now).join('');
  assert.match(cards,/A &quot;firm&quot; &lt;script&gt;/);
  assert.doesNotMatch(cards,/<script>|\uD83D/);
});

test('briefing labels reflect the source timestamp, never the time of rotation',()=>{
  assert.equal(snapshotLabel(true,'2026-12-30T19:00:00Z',now),'Sample jobs');
  for(const invalid of [null,undefined,'bad','2027-01-02T00:00:00Z']){
    assert.equal(snapshotLabel(false,invalid,now),'Workspace briefing');
  }
  assert.equal(snapshotLabel(false,'2026-12-29',now),'Listings · 29 Dec 2026');
  assert.match(snapshotLabel(false,'2026-12-30T10:00:00-08:00',now),/30 Dec 2026.*18:00 UTC/);
});
