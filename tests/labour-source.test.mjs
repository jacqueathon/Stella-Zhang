import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/labour-news.mjs';

const root='https://www.bls.gov/opub/ted/';
const path='/opub/ted/2026/weekly-wages.htm';
const lead=(date='December 30, 2026',href=path,title='Weekly wages &amp; employment')=>
  '<h2><a href="'+href+'">'+title+'</a></h2><p>'+date+'</p><p>Article text.</p>';
const html=body=>new Response(body,{headers:{'content-type':'text/html; charset=UTF-8'}});

const archive=root+'2026/';
const claims='https://www.dol.gov/index.php/newsroom/releases/eta';
async function invoke(t,fixture,method='GET',urls=[root],handler=createHandler(),clock='2026-12-30T20:00:00Z'){
  t.mock.method(Date,'now',()=>Date.parse(clock));
  const fetcher=t.mock.method(globalThis,'fetch',async url=>typeof fixture==='function'?fixture(url):html(url===root?fixture:''));
  const headers={},res={
    setHeader(k,v){headers[k]=v;},
    status(n){this.code=n;return this;},
    json(data){return data;}
  };
  const result=await handler({method,url:'/api/labour-news?url=ignored',headers:{cookie:'private'}},res);
  const calls=fetcher.mock.calls;
  fetcher.mock.restore();
  Date.now.mock.restore();
  if(method!=='GET'){
    assert.equal(res.code,405);
    assert.equal(headers.Allow,'GET');
    assert.equal(calls.length,0);
  }else{
    assert.equal(res.code,200);
    assert.deepEqual(calls.map(call=>call.arguments[0]),urls);
    for(const {arguments:[,opt]} of calls){
      assert.equal(opt.redirect,'error');
      assert.ok(opt.signal instanceof AbortSignal);
      assert.equal(opt.headers.accept,'text/html');
      assert.doesNotMatch(JSON.stringify(opt),/private|ignored/);
    }
    assert.match(headers['Cache-Control'],/s-maxage=(3600|300)/);
    assert.match(headers['X-Hydra-News'],/^ted=/);
  }
  return result;
}

test('reads just the dated BLS headline and strips inline markup',async t=>{
  const body=lead('December&nbsp;30, 2026',root+'2026/weekly-wages.htm','<b>Weekly wages</b> &amp; employment');
  assert.deepEqual(await invoke(t,body),{item:{title:'Weekly wages & employment',url:root+'2026/weekly-wages.htm',date:'2026-12-30'}});
});

test('skips a non-labour lead and takes the newest relevant recent item with its own date',async t=>{
  const body=lead(undefined,path,'Consumer prices')+'<h2>Recent Articles</h2>'+
    '<p>December 29, 2026</p><a href="2026/jobs.htm">Jobs for students ages 16&#8211;24</a>'+
    '<p>December 23, 2026</p><a href="'+path+'">Hourly earnings</a>';
  assert.deepEqual(await invoke(t,body),{item:{title:'Jobs for students ages 16–24',url:root+'2026/jobs.htm',date:'2026-12-29'}});
});

test('drops untrusted, malformed, stale and future articles without inventing a date',async t=>{
  for(const body of [lead('December 31, 2026'),lead('December 22, 2026'),lead('December 32, 2026'),
    lead(''),lead(undefined,'https://external.example'+path),lead(undefined,'//external.example'+path),
    lead(undefined,path.replace('2026','2025')),lead(undefined,path+'?query=yes'),
    lead(undefined,path,'Jobs '.repeat(26)),lead(undefined,path,'Jobs &lt;script&gt;'),
    '<script>'+lead()+'</script>','<!--'+lead()+'-->',lead().replace('<a ','<a hidden '),
    '<a href="'+path+'">Jobs</a><a href="/">Other</a>December 30, 2026']){
    assert.deepEqual(await invoke(t,body,'GET',[root,archive,claims]),{item:null});
  }
  assert.equal((await invoke(t,lead('December 23, 2026'),'GET',[root,archive,claims])).item,null);
  assert.equal((await invoke(t,lead('December 24, 2026'))).item.date,'2026-12-24');
});

test('rejects writes and limits failures to the fixed public sources',async t=>{
  assert.deepEqual(await invoke(t,'','POST'),{item:null});
  for(const fixture of [()=>{throw Error('timeout');},()=>new Response(lead(),{status:503}),
    ()=>new Response(lead()),lead()+' '.repeat(512*1024)]){
    assert.deepEqual(await invoke(t,fixture,'GET',[root,archive,claims]),{item:null});
  }
});

test('annual archive handles dated links, rejects invalid dates and keeps the newest publication',async t=>{
  const page='<li><a href="employment.htm">Employment across regions</a>&nbsp;(12/29/2026)</li>'+
    '<li><a href="/opub/ted/2026/jobs.htm">Jobs in education</a> (12/30/2026)</li>'+
    '<a href="wages.htm">Weekly wages report</a> (12/31/2026)'+
    '<a href="earnings.htm">Average earnings report</a> (11/60/2026)';
  const src=url=>html(url===archive?page:'<h2>Unavailable</h2>');
  assert.deepEqual((await invoke(t,src,'GET',[root,archive])).item,
    {date:'2026-12-30',url:archive+'jobs.htm',title:'Jobs in education'});
  const lastYear=await invoke(t,src,'GET',[root,root+'2027/',archive],createHandler(),'2027-01-01T01:00:00Z');
  assert.equal(lastYear.item.date,'2026-12-31');
});

test('does not retry a blocked host and validates the DOL release date against the link',async t=>{
  const row=(date,slug)=>'<span>'+date+'</span><h3><a href="/newsroom/releases/eta/eta'+slug+'">Unemployment Insurance Weekly Claims Report</a></h3>';
  const feed=row('December 30, 2026','20261228')+row('December 24, 2026','20261224');
  for(const status of [403,429]){
    const x=await invoke(t,url=>url===root?new Response('denied',{status}):html(feed),'GET',[root,claims]);
    assert.deepEqual(x.item,{date:'2026-12-24',url:'https://www.dol.gov/newsroom/releases/eta/eta20261224',title:'Unemployment Insurance Weekly Claims Report'});
  }
  const invalid=row('December 23, 2026','20261223')+row('December 31, 2026','20261231')+
    row('December 29, 2026','20261229').replace('href="/','href="https://bad.example/');
  const x=await invoke(t,url=>html(url===claims?invalid:''),'GET',[root,archive,claims]);
  assert.equal(x.item,null);
});

test('a transient failure can reuse a dated verified article, but never beyond seven days',async t=>{
  const handler=createHandler();
  const first=await invoke(t,lead(),'GET',[root],handler);
  const retry=await invoke(t,'','GET',[root,archive,claims],handler,'2026-12-31T01:00:00Z');
  assert.deepEqual(retry,first);
  const expired=await invoke(t,'','GET',[root,root+'2027/',archive,claims],handler,'2027-01-06T04:00:00Z');
  assert.equal(expired.item,null);
});

test('concurrent reads share the upstream request and expose only short diagnostics',async t=>{
  t.mock.method(Date,'now',()=>Date.parse('2026-12-30T20:00Z'));
  const fetcher=t.mock.method(globalThis,'fetch',async()=>html(lead()));
  const handler=createHandler(), results=[];
  await Promise.all([1,2].map(async()=>{
    const headers={};
    const response={setHeader(k,v){headers[k]=v;},status(){return this;},json(v){return v;}};
    results.push(await handler({method:'GET'},response));
    assert.equal(headers['X-Hydra-News'],'ted=ok;result=verified');
  }));
  assert.equal(fetcher.mock.calls.length,1);
  assert.deepEqual(results[0],results[1]);
});
