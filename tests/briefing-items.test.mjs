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
  assert.match(mix,/Marketing · 1 of 3 local titles/);
  assert.match(mix,/data-company="Sample A" data-keywords="Marketing analyst"/);
  assert.match(spread,/2 employers across 3 local adverts/);
  assert.match(spread,/Sample B accounts for 2 of 3/);
  assert.match(spread,/30 Dec 2026 UTC/);
  assert.doesNotMatch(mix+spread,/Board only|Stale|Former|growth/);
});

test('demo examples stay archived, and old board matches cannot masquerade as fresh listings',()=>{
  const job={company:'Sample',title:'Marketing Associate',checked:'2024-12-20'};
  const ctx={...context,matches:[job]};
  const preview=extraBriefs({...ctx,demo:true},[row('Analyst','Private')],[],now).join('');
  assert.match(preview,/1 sample title/);
  assert.match(preview,/Archived sample/);
  assert.doesNotMatch(preview,/Private|Latest check|local advert/);
  assert.doesNotMatch(extraBriefs(ctx,[],[],now).join(''),/matched advert|Latest check/);
});

test('application and task updates use the dashboard definitions and no private notes or titles',()=>{
  const leads={a:{type:'job',application:'Interviewing',notes:'Private'},b:{type:'job',application:'Rejected'},
    c:{type:'job',application:'Applied'},d:{type:'person',application:'Applied'}};
  const tasks=[{title:'Private',due:today},{due:'2026-01-01'},{due:today,completed:true}];
  const cards=extraBriefs({...context,leads,tasks},[],[],now);
  assert.match(cards[2],/2 active applications.*1 application at interview stage.*data-view="progress"/);
  assert.match(cards[3],/1 overdue task.*1 task due today.*data-view="tasks"/);
  assert.doesNotMatch(cards.join(''),/Private/);
});

test('event link belongs to a current dossier and expired events are replaced by a preparation prompt',()=>{
  const event={title:'Careers <panel>',date:'2027-01-12',id:'event" onclick="bad'};
  const slot=extraBriefs({...context,event},[],[],now)[4];
  assert.match(slot,/12 Jan 2027.*Careers &lt;panel&gt;.*data-action="event-dossier" data-id="event&quot;/);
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
  assert.equal(snapshotLabel(true,'2026-12-30T19:00:00Z',now),'Sample data');
  for(const invalid of [null,undefined,'bad','2027-01-02T00:00:00Z']){
    assert.equal(snapshotLabel(false,invalid,now),'Workspace briefing');
  }
  assert.equal(snapshotLabel(false,'2026-12-29',now),'Listings · 29 Dec 2026');
  assert.match(snapshotLabel(false,'2026-12-30T10:00:00-08:00',now),/30 Dec 2026.*18:00 UTC/);
});
