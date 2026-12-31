'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {region,vacancy,scan,preview}=require('./preview.cjs');
const {boards,forSource,validateExpansion}=require('../../collectors/hydrastack/expansion.cjs');
const {createBoardRun}=require('../../collectors/hydrastack/board-reads.cjs');
const sample=['Test','greenhouse','test'];
const entry={id:3,title:'Market Analyst',location:{name:'Garden Grove, CA'},
  absolute_url:'https://job-boards.greenhouse.io/test/jobs/3?ref=new',content:'A sample job description for a business analyst.'};
test('county selection requires local evidence and recognises multi-city listings',()=>{
  for (const area of ['Garden Grove, CA','Irvine CA','San Jose, CA or Irvine, CA','Orange, California, United States']) {
    assert.equal(region(area),'Orange County');
  }
  for (const area of ['Malibu, CA','Torrance CA','Los Angeles - HQ','Los Angeles - Greater Area']) {
    assert.equal(region(area),'Los Angeles County');
  }
  for(const area of ['Orange, NJ','Vancouver, Canada','Remote','Los Angeles, TX','Newport, CA','South Pasadena, FL']) {
    assert.equal(region(area),'');
  }
});
test('rejects inactive postings, interest forms and mismatched posting identities',()=>{
  for(const changes of [{active:false},{isListed:false},{title:"What's Your Passion"},{title:'General Application'}]){
    assert.equal(vacancy(sample,{...entry,...changes}),undefined);
  }
  for(const changes of [{id:4},{content:''},{absolute_url:'https://example.com/test/jobs/3'},
                        {absolute_url:'https://job-boards.greenhouse.io/other/jobs/3'}]){
    assert.throws(()=>vacancy(sample,{...entry,...changes}));
  }
  assert.equal(vacancy(sample,entry).url,'https://job-boards.greenhouse.io/test/jobs/3');
});
test('incomplete or duplicate responses never become a complete board',async()=>{
  for(const data of [{jobs:[entry,entry]},{jobs:[entry],meta:{total:2}},{jobs:[entry],more:true}]) {
    await assert.rejects(scan(sample,async()=>data));
  }
});
test('preview reads only approved boards and maintains partial status',async t=>{
  const summary=process.env.GITHUB_STEP_SUMMARY;
  delete process.env.GITHUB_STEP_SUMMARY;
  t.after(()=>{if(summary!==undefined)process.env.GITHUB_STEP_SUMMARY=summary;});
  t.mock.method(console,'log',()=>{});
  t.mock.method(console,'warn',()=>{});
  const urls=[];
  const reader=createBoardRun({request:async(url,options)=>{
    urls.push(url);
    assert.equal(options.redirect,'error');
    assert.deepEqual(options.headers,{Accept:'application/json'});
    if(url.includes('/spacekinetic/'))return new Response('',{status:403});
    return Response.json(url.includes('lever.co')?[]:{jobs:[]});
  }});
  const result=await preview(reader,async()=>{},boards);
  assert.equal(urls.length,14);
  assert.equal(new Set(boards.map(x=>x[1]+':'+x[2])).size,14);
  assert.equal(result.failed,1);
  assert.equal(result.counts.filter(c=>c.unavailable).length,1);
  assert.deepEqual(result.jobs,[]);
});

test('only reviewed regional boards share preview eligibility with the collector',()=>{
  const [employer_name,provider,board_token,company_website]=boards[0];
  const source={employer_name,provider,board_token,company_website,region_filter:'oc_la'};
  assert.equal(forSource({...source,board_token:'another'}),undefined);
  assert.equal(forSource({...source,region_filter:'all'}),undefined);
  assert.throws(()=>forSource({...source,company_website:'https://wrong.example'}));
  const audit={expansion:forSource(source),complete:true,cap:20};
  const row={...entry,absolute_url:entry.absolute_url.replace('/test/','/'+board_token+'/')};
  validateExpansion(audit,[row,{...row,id:4,title:"What's Your Passion"},{...row,id:5,active:false}]);
  assert.deepEqual([...audit.eligible],[[String(row.id),vacancy(boards[0],row).url]]);
  assert.throws(()=>validateExpansion({...audit,complete:false},[row]));
  assert.throws(()=>validateExpansion({...audit,cap:1},[row,{...row,id:4,active:false}]));
  const existing={};
  validateExpansion(existing,[row]);
  assert.equal(existing.eligible,undefined);
});
