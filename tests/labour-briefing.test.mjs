import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyArticle,fetchDailyArticle,labourItems} from '../dist/labour-briefing.mjs';
import {daily} from '../dist/market-radar.mjs';

const now=Date.parse('2026-12-30T19:15Z');
const ctx={matches:[],profile:{focus:'Marketing'},leads:{}};
const board={company:'Acme',title:'Marketing Analyst',checked:'2026-12-30T17:00Z'};
const article={title:'Regional jobs and earnings',date:'2026-12-30',url:'https://www.bls.gov/opub/ted/2026/jobs.htm'};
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

test('market links are dated, limited to BLS article URLs and never include active markup',()=>{
  for(const bad of [{date:'2027-01-01'},{date:'2026-12-23'},{date:'2026-02-30'},{title:'<script>alert(1)</script>'},
    {url:'https://www.bls.gov.other.example/opub/ted/2026/jobs.htm'},{url:article.url+'?redirect=1'},{url:'javascript:alert(1)'}]){
    assert.equal(dailyArticle({...article,...bad},now),null);
  }
  const recent=labourItems(now,{...article,title:'Jobs & employment in the region'}).join('');
  assert.match(recent,/Jobs &amp; employment.*30 Dec 2026.*noopener noreferrer/);
});

test('reading a briefing reuses public news and fails safely on upstream errors',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async()=>Response.json({item:article}));
  assert.equal((await fetchDailyArticle(now)).date,article.date);
  await fetchDailyArticle(now+5000);
  assert.equal(stub.mock.calls.length,1);
  const [url,opt]=stub.mock.calls[0].arguments;
  assert.equal(url,'/api/labour-news');
  assert.equal(opt.credentials,'omit');
  assert.equal(opt.referrerPolicy,'no-referrer');
  stub.mock.mockImplementation(async()=>{throw Error('offline');});
  assert.equal(await fetchDailyArticle(now+3600001),null);
  assert.match(daily(ctx,[],[],now),/My matches/);
});
