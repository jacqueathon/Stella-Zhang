import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/labour-news.mjs';

const root='https://www.bls.gov/opub/ted/';
const path='/opub/ted/2026/weekly-wages.htm';
const lead=(date='December 30, 2026',href=path,title='Weekly wages &amp; employment')=>
  '<h2><a href="'+href+'">'+title+'</a></h2><p>'+date+'</p><p>Article text.</p>';
const html=body=>new Response(body,{headers:{'content-type':'text/html; charset=UTF-8'}});

async function invoke(t,fixture,method='GET'){
  t.mock.method(Date,'now',()=>Date.parse('2026-12-30T20:00:00Z'));
  const fetcher=t.mock.method(globalThis,'fetch',async()=>typeof fixture==='function'?fixture():html(fixture));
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
    assert.equal(calls.length,1);
    const [url,options]=calls[0].arguments;
    assert.equal(url,root);
    assert.deepEqual(options,{redirect:'error',signal:options.signal});
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(headers['Cache-Control'],'public, max-age=0, s-maxage='+(result.item?21600:300));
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
    assert.deepEqual(await invoke(t,body),{item:null});
  }
  assert.equal((await invoke(t,lead('December 23, 2026'))).item,null);
  assert.equal((await invoke(t,lead('December 24, 2026'))).item.date,'2026-12-24');
});

test('rejects writes and tolerates failures without fetching a second URL',async t=>{
  assert.deepEqual(await invoke(t,'','POST'),{item:null});
  for(const fixture of [()=>{throw Error('timeout');},()=>new Response(lead(),{status:503}),
    ()=>new Response(lead()),lead()+' '.repeat(512*1024)]){
    assert.deepEqual(await invoke(t,fixture),{item:null});
  }
});
