import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scope,collect} from './collect.mjs';

test('geography and workplace must both match',()=>{
  for(const [label,mode,country,expected] of [
    ['US - Remote','','','us'],['Remote USA','','','us'],['Remote California','','','ca'],
    ['Irvine, CA','remote','US','ca'],['Remote','Remote','United States','us'],
    ['Remote','','',''],['Krakow','remote','PL',''],['US','onsite','',''],
    ['Remote US','Hybrid','',''],['Canada - Remote','remote','CA',''],
    ['Remote - Texas','','','us'],['Remote - Georgia','','',''],['Non-remote US','','',''],
    ['Remote CA','','',''],['US remote except California','','',''],['California','','','']
  ])assert.equal(scope(label,mode,country),expected,label);
});
const board=provider=>({provider,board_token:'sample',max_jobs:5000});
test('Greenhouse descriptions, no hybrid Ashby and strict token',async()=>{
  const g=await collect(board('greenhouse'),async()=>({jobs:[{id:1,title:'Finance',location:{name:'California Remote'},content:'&lt;p&gt;Salary&lt;/p&gt;',absolute_url:'https://job-boards.greenhouse.io/sample/jobs/1'}]}));
  assert.equal(g.items[0].description,'Salary');
  const b={...board('ashby'),board_token:'rivianvw.tech'};
  const a=await collect(b,async()=>({jobs:[{id:'1',title:'Dev',location:'Irvine, CA',isRemote:true,workplaceType:'Hybrid'}]}));
  assert.equal(a.items.length,0);
  await assert.rejects(collect({...b,board_token:'..'},()=>assert.fail()));
});
test('Lever handles pages, aborts a partial board',async()=>{
  const page=Array.from({length:100},(_,id)=>({id:id+1,text:'Ops',categories:{location:'London'}}));
  const last={id:101,text:'Design',categories:{location:'US - Remote'},descriptionPlain:'Role',hostedUrl:'https://jobs.lever.co/sample/1'};
  const result=await collect(board('lever'),async url=>url.endsWith('skip=0')?page:[last]);
  assert.equal(result.listed_count,101);
  assert.equal(result.items.length,1);
  await assert.rejects(collect(board('lever'),async url=>url.endsWith('skip=0')?page:null));
});
test('SmartRecruiters confirms US remote detail',async()=>{
  const x={id:'10',name:'Engineer',location:{country:'us',region:'California',remote:true}};
  const r=await collect(board('smartrecruiters'),async url=>url.endsWith('/10')?{
    ...x,company:{identifier:'sample'},visibility:'PUBLIC',postingUrl:'https://jobs.smartrecruiters.com/sample/10',
    jobAd:{sections:{jobDescription:{text:'Role'}}}
  }:{totalFound:1,content:[x]});
  assert.equal(r.items[0].scope,'ca');
});

test('general application skipped, exact legacy Greenhouse posting upgraded, mismatch rejected',async()=>{
  const row={id:123,title:'Apply Here',location:{name:'Irvine, CA (Open to Remote)'},
    content:'Description',absolute_url:'http://boards.greenhouse.io/sample/jobs/123?gh_jid=123'};
  const run=x=>collect(board('greenhouse'),async()=>({jobs:[{...row,...x}]}));
  assert.deepEqual(await run({title:'Salesforce Developer - Future Opportunities'}),{listed_count:1,items:[]});
  assert.deepEqual(await run({}),{listed_count:1,items:[]});
  assert.equal((await run({title:'Analyst'})).items[0].url,'https://boards.greenhouse.io/sample/jobs/123?gh_jid=123');
  await assert.rejects(run({id:234,title:'Analyst'}));
});
