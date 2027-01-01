import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/job-posting.mjs';

const url='https://job-boards.greenhouse.io/example/jobs/42?gh_jid=42';
const job={id:42,absolute_url:url,title:'Analyst',company_name:'Example',location:{name:'Irvine'},
  content:'&lt;p&gt;Research &amp;amp; analysis&lt;/p&gt;',internal_job_id:123};
async function request(t,posting,fixture,expected,method='GET',extra=''){
  const mock=t.mock.method(globalThis,'fetch',async()=>fixture instanceof Response?fixture:Response.json(fixture));
  const headers={},res={
    setHeader(k,v){headers[k]=v;},
    status(code){this.code=code;return this;},
    json(data){return data;}
  };
  const data=await handler({method,url:'/api/job-posting?url='+encodeURIComponent(posting)+extra,
    headers:{cookie:'private',authorization:'private'}},res);
  const calls=mock.mock.calls;
  mock.mock.restore();
  assert.equal(headers['Cache-Control'],'no-store');
  assert.equal(calls.length,expected?1:0);
  if(expected){
    const [api,options]=calls[0].arguments;
    assert.equal(api,expected);
    assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(options.headers,{accept:'application/json'});
  }
  if(res.code!==200)assert.equal(data,null);
  return {code:res.code,data};
}

const base='https://boards-api.greenhouse.io/v1/boards/';
test('only public text and the exact employer URL leave the fallback',async t=>{
  for(const [posting,board] of [[url,'example'],['https://www.sofi.com/careers/job/42/','sofi'],
    ['https://careers.airbnb.com/positions/42/?gh_jid=42','airbnb']]){
    const result=await request(t,posting,{...job,absolute_url:posting},base+board+'/jobs/42');
    assert.deepEqual(result,{code:200,data:{url:posting,title:'Analyst',employer:'Example',
      location:'Irvine',description:'Research & analysis'}});
  }
});

test('never shares board tracking data or accepts a conflicting posting ID',async t=>{
  const posting=url.split('?')[0],api=base+'example/jobs/42';
  const result=await request(t,posting,{...job,absolute_url:posting+'?utm_source=test'},api);
  assert.equal(result.data.url,posting);
  assert.equal((await request(t,posting,{...job,absolute_url:posting+'?gh_jid=43'},api)).code,404);
  assert.equal((await request(t,posting+'?token=private',null,null)).code,400);
});

test('older Greenhouse board aliases resolve only with the same board and job ID',async t=>{
  const older='https://boards.greenhouse.io/example/jobs/42';
  const api=base+'example/jobs/42';
  const {data}=await request(t,older,job,api);
  assert.equal(data.url,older);
  for(const other of [url.replace('example','other'),url.replaceAll('42','43'),url.replace('job-boards.','fake.')])
    assert.equal((await request(t,older,{...job,absolute_url:other},api)).code,404);
});

test('Lever, SmartRecruiters and Ashby match a published posting by board, URL and ID',async t=>{
  const id='7a67a500-7e92-4b68-9ae9-f4648375ea55';
  const lever='https://jobs.lever.co/team/'+id,ashby='https://jobs.ashbyhq.com/team/'+id;
  const smart='https://jobs.smartrecruiters.com/Team/123-analyst';
  const row={id,title:'Analyst',jobUrl:ashby,isListed:true,descriptionPlain:'Research'};
  const posting={id:'123',name:'Analyst',company:{identifier:'Team',name:'Example'},visibility:'PUBLIC',
    postingUrl:smart,jobAd:{sections:{responsibilities:{text:'<p>Research</p>'}}}};
  const cases=[
    [lever,{id,text:'Analyst',hostedUrl:lever,lists:[{content:'<p>Research</p>'}]},
      'https://api.lever.co/v0/postings/team/'+id+'?mode=json'],
    [smart,posting,'https://api.smartrecruiters.com/v1/companies/Team/postings/123'],
    [ashby,{jobs:[{...row,id:'other'},row]},'https://api.ashbyhq.com/posting-api/job-board/team']
  ];
  for(const [link,fixture,api] of cases){
    const {data}=await request(t,link,fixture,api);
    assert.equal(data.url,link);
    assert.equal(data.title,'Analyst');
    assert.equal(data.description,'Research');
  }
  for(const bad of [{visibility:'PRIVATE'},{company:{identifier:'Wrong'}},{active:false}])
    assert.equal((await request(t,smart,{...posting,...bad},cases[1][2])).code,404);
  assert.equal((await request(t,ashby,{jobs:[{...row,isListed:false}]},cases[2][2])).code,404);
});

test('declines malformed requests before any outbound read',async t=>{
  assert.equal((await request(t,url,null,null,'POST')).code,405);
  assert.equal((await request(t,url,null,null,'GET','&url=x')).code,400);
  for(const link of ['https://unknown.example/42',url.replace('https:','http:'),url.replace('io/','io:81/'),
    url.replace('://','://user@'),url+'#x',url.replace('jid=42','jid=43'),url+'&gh_jid=42',
    url.replace('example','..'),url.replace('example','team%2Fother'),url+'x'.repeat(2048)])
    assert.equal((await request(t,link,null,null)).code,400);
});

test('fails closed on mismatched, unavailable or oversized responses',async t=>{
  const api=base+'example/jobs/42';
  for(const bad of [{...job,id:41},{...job,absolute_url:url.replace('example','other')},
    {...job,application_deadline:'2020-01-01'},new Response(null,{status:404})])
    assert.equal((await request(t,url,bad,api)).code,404);
  for(const bad of [new Response(null,{status:503}),new Response('not JSON'),
    Response.json({...job,extra:'x'.repeat(5*1024*1024)})])
    assert.equal((await request(t,url,bad,api)).code,502);
});
