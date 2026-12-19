import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listing, refreshMs} from '../dist/job-feed.mjs';

const job = {employer:'CompassX Group',domain:'compassx.com',title:'Analyst',
  location:'Irvine',observed:'2026-12-17T22:46:25Z',url:'https://jobs.lever.co/compassx/sample'};

test('uses company domain for new employers and keeps fallback initials',()=>{
  const html = listing(job);
  assert.match(html,/domain=compassx.com/);
  assert.match(html,/company-initials">CG/);
  assert.match(html,/Last seen/);
  assert.equal(refreshMs,14400000);
});

test('escapes listing data and rejects unexpected outbound links',()=>{
  const html = listing({...job,title:'<img onerror=alert(1)>',domain:'x.com/"',location:'<script>'});
  assert.doesNotMatch(html,/<img|<script>/);
  assert.match(html,/&lt;img/);
  for(const url of ['javascript:alert(1)','https://jobs.lever.co.evil.example/','https://user@jobs.lever.co/']) {
    assert.equal(listing({...job,url}),'');
  }
});

test('new feeds link to posting pages only',()=>{
  for (const url of ['https://jobs.smartrecruiters.com/Experian/123-analyst',
      'https://broadcom.wd1.myworkdayjobs.com/External_Career/job/CA/Analyst_1'])
    assert.ok(listing({...job,url}).includes(url));
  for (const url of ['https://jobs.smartrecruiters.com/login','https://example.myworkdayjobs.com/jobs',
    'https://fake.wd1.myworkdayjobs.com.evil.com/site/job/1','https://jobs.smartrecruiters.com:123/c/123'])
    assert.equal(listing({...job,url}),'');
});
