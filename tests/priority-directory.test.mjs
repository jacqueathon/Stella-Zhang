import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryPeople,prioritise,savedRoles} from '../dist/priority-directory.mjs';
import {recommend} from '../dist/career-research.mjs';
import {filterContacts} from '../dist/contacts.mjs';

const now=Date.parse('2026-12-24T12:00:00Z');
const source={kind:'speaker',topic:'Leadership',source_url:'https://ics.uci.edu/event/test/',school:'',checked_on:'2026-12-20'};
const rows=['Marketing','Finance','Engineering'].map((title,i)=>({...source,title,name:'Speaker '+i,
  company:['Brand','Bank','Figma'][i],id:'net-'+String(i).repeat(24)}));
const people=directoryPeople([],rows);
const top=(profile,saved=[],live=[])=>prioritise(people,profile,saved,live,now)[0];
test('different goals, same immutable directory',()=>{
  assert.equal(top({roles:'Growth'}).company,'Brand');
  assert.equal(top({focus:'Banking'}).company,'Bank');
  assert.equal(top({skills:['Software']}).company,'Figma');
  assert.equal(people[0].priority,undefined);
  assert.equal(top({}).priority.points,0);
});
test('posting and archived saves, no completed roles or cross-profile carryover',()=>{
  const job={title:'Finance analyst',company:'Bank Inc.'};
  const saved=savedRoles({x:{type:'job',posting:job},a:{type:'job'},b:{type:'person'},c:{type:'job',stage:'Completed'}},()=>job);
  assert.equal(saved.length,2);
  assert.equal(top({roles:'Marketing'},saved).company,'Bank');
  assert.equal(top({roles:'Marketing'}).company,'Brand');
  assert.equal(top({},[{title:'Manager',company:'BankWest'}]).priority.points,0);
});
test('live signal comes from actual matcher, expires with it, leaves ranking intact',()=>{
  const job={id:'figma:1',title:'Growth Associate',company:'Figma',location:'Irvine, CA',skills:[],v:[10000,0],
    checked:new Date(now-1000).toISOString(),url:'https://boards.greenhouse.io/figma/jobs/1'};
  const data={terms:{marketing:[10000,0]},sources:[{company:'Figma',checked:job.checked,count:1}],jobs:[job]};
  const profile={goal:'marketing'}, before=recommend(data,profile,now);
  assert.equal(top(profile,[],before.map(x=>x.job)).company,'Figma');
  assert.deepEqual(recommend(data,profile,now),before);
  assert.equal(top(profile,[],recommend(data,profile,now+86400000).map(x=>x.job)).company,'Brand');
});
test('school requires explicit evidence, unsafe links excluded and bookmarks preserved',()=>{
  const valid={...rows[0],school:'University of California, Irvine'};
  const list=directoryPeople([],[valid,valid,{...rows[1],source_url:'https://ics.uci.edu.evil.org/a'}]);
  assert.equal(list.length,1);
  assert.equal(prioritise(list,{university:'UCI'},[],[],now)[0].priority.points,15);
  assert.equal(prioritise(list,{university:'UCLA'},[],[],now)[0].priority.points,0);
  assert.equal(filterContacts(list,{[valid.id]:{}},'Brand',true).visible.length,1);
});
test('different employer uses field-only reason, never implies vacancy ownership',()=>{
  const p=top({},[{title:'Software developer',company:'Other'}]);
  assert.equal(p.company,'Figma');
  assert.deepEqual(p.priority.reasons,['Same field as a saved role · engineering']);
});
