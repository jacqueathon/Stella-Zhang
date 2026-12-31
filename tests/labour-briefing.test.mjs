import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyArticle,fetchDailyArticle,labourItems} from '../dist/labour-briefing.mjs';
import {daily} from '../dist/market-radar.mjs';

const now=Date.parse('2026-12-30T19:15Z');
const ctx={matches:[],profile:{focus:'Marketing'},leads:{}};
const board={company:'Acme',title:'Marketing Analyst',checked:'2026-12-30T17:00Z'};
const article={title:'Regional jobs and earnings',date:'2026-12-30',url:'https://www.bls.gov/opub/ted/2026/jobs.htm'};
const claims={title:'Unemployment Insurance Weekly Claims Report',date:'2026-12-23',
  url:'https://www.dol.gov/newsroom/releases/eta/eta20261223'};
const first=html=>html.split('</li>')[0];

test('new employer openings require a recent, confirmed publication date',()=>{
  const match=published=>first(daily({...ctx,matches:[{...board,published}]},[],[],now));
  assert.match(match('2026-12-28'),/Acme has listed “Marketing Analyst” as a new opening.*published this opening on 28 Dec 2026/);
  for(const published of [null,'2026-12-15','2027-01-01','bad'])assert.doesNotMatch(match(published),/new opening/);
  const recent={...board,employer:'Acme',discovered:'2026-12-29',observed:'2026-12-30'};
  const found=first(daily(ctx,[recent],[],now));
  assert.match(found,/Acme listed .*first spotted this role on 29 Dec 2026/);
  assert.doesNotMatch(found,/published|new opening/);
  assert.match(first(daily({...ctx,demo:true,matches:[{...board,published:'2026-12-30'}]},[],[],now)),/advertised .*archive/);
});

test('local payrolls and survey opinions have distinct release times, sources and expiry',()=>{
  const html=labourItems(now).join('');
  assert.match(html,/55,100.*November 2026.*bls.gov/);
  assert.match(html,/60%.*expect.*Harris Poll.*29 Dec 2026.*1,001.*66%.*Read survey/);
  assert.match(html,/20.4%.*17.9%/);
  assert.doesNotMatch(labourItems(Date.parse('2026-12-30T14:59Z')).join(''),/55,100/);
  assert.equal(labourItems(Date.parse('2027-01-31')).length,0);
});

test('BLS article links are dated and never include active markup',()=>{
  for(const bad of [{date:'2027-01-01'},{date:'2026-12-23'},{date:'2026-02-30'},{title:'<script>alert(1)</script>'},
    {url:'https://www.bls.gov.other.example/opub/ted/2026/jobs.htm'},{url:article.url+'?redirect=1'},{url:'javascript:alert(1)'}]){
    assert.equal(dailyArticle({...article,...bad},now),null);
  }
  const recent=labourItems(now,{...article,title:'Jobs & employment in the region'}).join('');
  assert.match(recent,/Jobs &amp; employment.*30 Dec 2026.*noopener noreferrer/);
  assert.match(first(recent),/Jobs &amp; employment/);
  assert.match(labourItems(now,{...article,date:'2026-12-29'})[0],/55,100/);
});

test('weekly claims require the exact DOL release path, title and unexpired publication date',()=>{
  const date=Date.parse('2026-12-29T23:59:59Z');
  const row=labourItems(date,claims).find(s=>s.includes(claims.url));
  assert.match(row,/US Department of Labor · 23 Dec 2026 · Weekly unemployment claims/);
  assert.match(row,/rel="noopener noreferrer"/);
  assert.match(row,/data-topic="source"/);
  assert.doesNotMatch(row,/Bureau of Labor Statistics|The Economics Daily/);
  for(const bad of [{date:'2026-12-24'},{title:'Weekly claims'},{title:claims.title+' '},
    {url:claims.url.replace('.gov/', '.gov.example/')},{url:claims.url+'?other=1'},{url:claims.url+'/'},
    {url:claims.url.replace('eta20261223','eta20261224')}])assert.equal(dailyArticle({...claims,...bad},date),null);
  assert.equal(dailyArticle(claims,Date.parse('2026-12-30')),null);
  assert.equal(dailyArticle(claims,Date.parse('2026-12-22')),null);
});

test('simultaneous visits share a fetch and retain only validated public data during an outage',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async()=>Response.json({item:{...article,extra:'discard'}}));
  const both=await Promise.all([fetchDailyArticle(now),fetchDailyArticle(now+100)]);
  assert.deepEqual(both,[article,article]);
  await fetchDailyArticle(now+899999);
  assert.equal(stub.mock.calls.length,1);
  const [url,opt]=stub.mock.calls[0].arguments;
  assert.equal(url,'/api/labour-news');
  assert.equal(opt.credentials,'omit');
  assert.equal(opt.referrerPolicy,'no-referrer');
  assert.equal(opt.redirect,'error');
  stub.mock.mockImplementation(async()=>{throw Error('offline');});
  assert.deepEqual(await fetchDailyArticle(now+900000),article);
  assert.deepEqual(await fetchDailyArticle(now+959999),article);
  assert.equal(stub.mock.calls.length,2);
  stub.mock.mockImplementation(async()=>Response.json({item:{...article,url:'https://external.example/'}}));
  assert.deepEqual(await fetchDailyArticle(now+960000),article);
  assert.equal(stub.mock.calls.length,3);
  stub.mock.mockImplementation(async()=>Response.json({item:{...article,date:'2026-12-29'}}));
  assert.deepEqual(await fetchDailyArticle(now+1020000),article);
  assert.equal(await fetchDailyArticle(Date.parse('2027-01-06')),null);
  assert.match(daily(ctx,[],[],now),/My matches/);
});

test('an empty feed retries on the next visit after one minute and drops a cached item at seven days',async t=>{
  const {fetchDailyArticle:read}=await import('../dist/labour-briefing.mjs?empty');
  const start=Date.parse('2026-12-29T23:58:00Z');
  const stub=t.mock.method(globalThis,'fetch',async()=>Response.json({item:null}));
  assert.equal(await read(start),null);
  stub.mock.mockImplementation(async()=>Response.json({item:claims}));
  assert.equal(await read(start+59999),null);
  assert.deepEqual(await read(start+60000),claims);
  assert.equal(stub.mock.calls.length,2);
  assert.equal(await read(start+120000),null);
  assert.equal(stub.mock.calls.length,3);
});
