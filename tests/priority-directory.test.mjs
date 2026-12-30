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

test('a source-backed profile is separate from its source and does not affect priority',()=>{
  const linkedin_url='https://www.linkedin.com/in/Example-Profile_12';
  const leader={...rows[1],kind:'leadership',company:'Rivian',source_url:'https://rivian.com/our-company'};
  for(const row of [rows[0],leader]){
    const [person]=directoryPeople([],[{...row,linkedin_url}]);
    assert.deepEqual(person.linkedin,{label:'LinkedIn profile',url:linkedin_url});
    assert.equal(person.sourceUrl,row.source_url);
    assert.equal(person.url,row.source_url);
    assert.equal(person.lastChecked,row.checked_on);
    assert.deepEqual(prioritise([person],{roles:'Marketing'},[],[],now)[0].priority,
      prioritise(directoryPeople([],[row]),{roles:'Marketing'},[],[],now)[0].priority);
  }
});

test('missing or unsafe profiles offer only an encoded people search',()=>{
  const row={...rows[0],name:"Zoë O'Connor & Kim",company:'A+B #1?x=1&next=2'};
  const prefix='https://www.linkedin.com/in/';
  for(const linkedin_url of [undefined,null,42,[prefix+'valid'],'',prefix,prefix+'a'.repeat(101),
    'http://www.linkedin.com/in/foo','https://www.linkedin.com.evil.org/in/foo',
    'https://www.linkedin.com@evil.org/in/foo','https://www.linkedin.com/company/foo',
    prefix+'name/',prefix+'name?track=1',prefix+'name#test',prefix+'name\n',prefix+'name\r\n',prefix+'a%2Fb']){
    const [person]=directoryPeople([],[{...row,linkedin_url}]);
    assert.equal(person.linkedin.label,'Search LinkedIn');
    const search=new URL(person.linkedin.url);
    assert.equal(search.origin+search.pathname,'https://www.linkedin.com/search/results/people/');
    assert.deepEqual([...search.searchParams],[['keywords',row.name+' '+row.company]]);
    assert.equal(search.hash,'');
  }
});

test('legacy sources and existing contacts do not inherit a profile from another record',()=>{
  const row={...rows[0],linkedin_url:'https://www.linkedin.com/in/example'};
  const legacy={...row,source_url:'https://ics.uci.edu/legacy/'};
  assert.equal(directoryPeople([],[legacy])[0].linkedin.label,'Search LinkedIn');
  assert.equal(directoryPeople([],[{...row,source_url:'https://example.org/event/test/'}]).length,0);
  const base={name:row.name,company:row.company,own:true};
  assert.deepEqual(directoryPeople([base],[row]),[base]);
  assert.equal(base.linkedin,undefined);
});
