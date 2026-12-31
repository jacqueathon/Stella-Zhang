'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {endpoint,hydrate,createSmartReader,fetchDetails}=require('./hydrate-smart.cjs');
const board=['Acme','smartrecruiters','Acme1'];
const job={employer:'Acme',provider:'smartrecruiters',id:'123',title:'Analyst',location:'Irvine, CA',
  county:'Orange County',url:'https://jobs.smartrecruiters.com/Acme1/123'};
const d={id:'123',name:'Analyst',company:{identifier:'Acme1',name:'Acme'},visibility:'PUBLIC',active:true,
  location:{city:'Irvine',country:'us',region:'CA'},postingUrl:job.url+'-analyst',releasedDate:'2026-12-10T10:30:00Z',
  jobAd:{sections:{jobDescription:{title:'Description',text:'<p>Investigate business performance and growth opportunities.</p>'},
    qualifications:{title:'Qualifications',text:'Analytical skills'}}},compensation:{min:20,max:24,currency:'USD',period:'HOURLY'},
  typeOfEmployment:{label:'Part-time'}};
const options={now:Date.parse('2026-12-30T18:00:00Z'),plain:html=>html.replace(/<[^>]*>/g,''),region:loc=>loc==='Irvine, CA'?'Orange County':''};

test('public description uses approved identity, stable URL, qualifications and compensation',()=>{
  assert.equal(endpoint(board,job),'https://api.smartrecruiters.com/v1/companies/Acme1/postings/123');
  const value=hydrate(board,job,d,options);
  assert.deepEqual(value,{provider:'smartrecruiters',external_id:'123',title:'Analyst',location:'Irvine, CA',
    source_url:job.url,employment_type:'Part-time',
    description:'Description\n\nInvestigate business performance and growth opportunities.\n\nQualifications\n\nAnalytical skills\n\nUSD 20 - 24 HOURLY'});
});

test('rejects invalid boards, mismatched detail identities, source targets and stale or missing evidence',()=>{
  for(const b of [['Other',board[1],board[2]],['Acme','other','Acme1'],['Acme',board[1],'../Acme1']]){
    assert.throws(()=>endpoint(b,job));
  }
  for(const url of [job.url+'/apply',job.url+'?next=untrusted',job.url+'0',job.url+'-foo/bar',
    'https://example.org/Acme1/123','https://user@jobs.smartrecruiters.com/Acme1/123']){
    assert.throws(()=>hydrate(board,job,{...d,postingUrl:url},options));
  }
  for(const diff of [{id:'124'},{name:'Other'},{active:false},{visibility:'INTERNAL'},
    {company:{...d.company,identifier:'wrong'}},{company:{...d.company,name:'Other'}},
    {location:{...d.location,city:'Anaheim'}},{location:{...d.location,region:'KY'}},
    {location:{...d.location,country:'CA'}},{releasedDate:'2026-01-01'},{releasedDate:'2027-01-01'},
    {jobAd:{}},{jobAd:{sections:{jobDescription:{text:'<p></p>'}}}}]){
    assert.throws(()=>hydrate(board,job,{...d,...diff},options));
  }
  assert.throws(()=>hydrate(board,{...job,county:'Los Angeles County'},d,options));
});

function fake(replies){
  let now=options.now;
  const calls=[],waits=[];
  const read=createSmartReader({clock:()=>now,pause:async ms=>{waits.push(ms);now+=ms;},
    request:async(url,init)=>{
      assert.equal(url,endpoint(board,job));
      assert.deepEqual(init.headers,{Accept:'application/json'});
      assert.equal(init.redirect,'error');
      assert.equal(init.method,undefined);
      calls.push(now);
      return replies.shift();
    }});
  return {read,waits,calls};
}

test('detail calls are serial and spaced, even under concurrent requests',async()=>{
  const {read,calls,waits}=fake([Response.json(d),Response.json(d),Response.json(d)]);
  const rows=await Promise.all([1,2,3].map(()=>fetchDetails(board,job,{...options,read})));
  assert.ok(rows.every(r=>r.source_url===job.url));
  assert.equal(calls.length,3);
  assert.deepEqual(waits,[1000,1000]);
});

test('short Retry-After delays the following request and never retries the first',async()=>{
  for(const hint of ['7',new Date(options.now+7000).toUTCString()]){
    const {read,waits,calls}=fake([new Response('',{status:503,headers:{'Retry-After':hint}}),Response.json(d)]);
    await assert.rejects(read(board,job),e=>e.status===503 && e.retryAfter===7000);
    assert.equal(calls.length,1);
    await read(board,job);
    assert.deepEqual(waits,[7000]);
    assert.equal(calls.length,2);
  }
});

test('denied, throttled, malformed or long holds block every queued detail read',async()=>{
  for(const [status,hint] of [[401,'2'],[403,'0'],[429,'10'],[503,'31'],[503,'n/a']]){
    const {read,calls}=fake([new Response('',{status,headers:{'Retry-After':hint}})]);
    const outcomes=await Promise.allSettled([read(board,job),read(board,job)]);
    assert.ok(outcomes.every(r=>r.status==='rejected' && r.reason.stop && r.reason.status===status));
    assert.equal(calls.length,1);
  }
});

test('invalid preview identity makes zero requests and missing postings are never retried',async()=>{
  const {read,calls}=fake([new Response('',{status:404})]);
  await assert.rejects(read(board,{...job,url:'https://example.com'}));
  assert.equal(calls.length,0);
  await assert.rejects(read(board,job),e=>e.status===404);
  assert.equal(calls.length,1);
});
