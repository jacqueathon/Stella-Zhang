'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {boards,scan}=require('./preview.cjs');
const {local,reviewPage,interest}=require('./review.cjs');
const {annotate}=require('./signals.cjs');
const {key,place}=require('../../collectors/hydrastack/daily-discovery.cjs');
const sample=['Example','greenhouse','example'];
const opening={title:'Data Analyst',id:73,location:{name:'Irvine, CA (Hybrid)'},
  absolute_url:'https://boards.greenhouse.io/example/jobs/73?gh_jid=73',
  content:'This public listing is used for a simulated read.'};
test('one public board per additional employer and no duplicate provider IDs',()=>{
  assert.ok(boards.length>=200);
  assert.equal(boards.length,new Set(boards.map(b=>key(b[0]))).size);
  assert.equal(boards.length,new Set(boards.map(b=>b[1]+':'+b[2].toLowerCase())).size);
  for(const [,p,t] of boards){
    assert.ok(['greenhouse','lever','ashby','smartrecruiters'].includes(p));
    assert.match(t,/^[\w-]+(?:\.[\w-]+)*$/);
  }
});
test('location evidence must resolve to a regional city',()=>{
  for(const name of ['United States, California, Irvine','Irvine, CA (On-site)','Irvine, CA, US','Irvine, CA 92618']){
    assert.equal(place(local(name)).region,'Orange County');
  }
  assert.equal(local('Irvine',{addressLocality:'Irvine',addressRegion:'CA',addressCountry:'US'}),'Irvine, CA');
  assert.equal(local('Irvine',{addressLocality:'Irvine',addressRegion:'KY',addressCountry:'US'}),'Irvine');
  assert.deepEqual(reviewPage(sample,[{...opening,location:{name:'Irvine, KY'}}]),[]);
});
test('a restricted or mismatched custom posting never reaches results',()=>{
  assert.equal(reviewPage(sample,[opening])[0].url,'https://boards.greenhouse.io/example/jobs/73');
  for(const u of ['https://boards.greenhouse.io/example/jobs/73?gh_jid=77','https://bad.example/role?gh_jid=73',
    'https://user@boards.greenhouse.io/example/jobs/73','https://www.neros.tech/role?gh_jid=73']){
    assert.throws(()=>reviewPage(sample,[{...opening,absolute_url:u}]));
  }
  const url='https://www.neros.tech/role?gh_jid=73';
  const board=['Neros Technologies','greenhouse','nerostechnologies'];
  assert.equal(reviewPage(board,[{...opening,absolute_url:url}])[0].url,url);
  assert.throws(()=>reviewPage(board,[{...opening,absolute_url:url+'1'}]));
});
test('generic, speculative and employee-only roles stay out of the preview',()=>{
  for(const title of ['Open application','Join our talent pipeline','Analyst - Future Opening',
     'INTERNAL APPLICANTS ONLY - Office Manager','Drop a Resume','General submissions','General Internship Application']){
    assert.ok(interest.test(title),title);
    assert.deepEqual(reviewPage(sample,[{...opening,title}]),[]);
  }
  assert.ok(!interest.test('General Manager'));
});
test('education and employment history are employer indicators, separate from title tags',()=>{
  const a=annotate({title:'Business Intelligence Intern',employer:'Hot Topic'});
  assert.ok(a.history && a.merage.includes('MSBA') && a.early && a.analytics);
  const b=annotate({title:'Internal Auditor',employer:'Example Corp'});
  assert.ok(!b.history && !b.merage && !b.early && !b.analytics);
});
test('dotted Lever tokens may not escape their board',async()=>{
  const result=await scan(['Example','lever','example.us'],async u=>{
    assert.equal(new URL(u).pathname,'/v0/postings/example.us');return [];
  });
  assert.equal(result.listed,0);
  await assert.rejects(scan(['Example','lever','../other'],async()=>[]));
});
