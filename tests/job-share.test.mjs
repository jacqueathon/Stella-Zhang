import test from 'node:test';
import assert from 'node:assert/strict';
import {jobHash,readSharedJob,shareJob,shareButton} from '../dist/job-share.mjs';
import {jobs} from '../dist/data.mjs';

test('share IDs preserve the exact public posting across job boards',()=>{
  const cases=[
    ['boards.greenhouse.io/accenturefederalservices/jobs/4703608006','gh/accenturefederalservices/4703608006'],
    ['job-boards.greenhouse.io/doordashusa/jobs/8510190','greenhouse/doordashusa/8510190'],
    ['boards.greenhouse.io/andurilindustries/jobs/41340?gh_jid=41340'],
    ['job-boards.greenhouse.io/trace3/jobs/4123?gh_jid=4123'],
    ['jobs.lever.co/qvest.us/024c05cb-7d2f-4529-b298-894e37b4e763'],
    ['jobs.ashbyhq.com/rivianvw.tech/02d76b9e-4b17-45cf-b5d9-c65e3868a301'],
    ['jobs.smartrecruiters.com/Experian/744000157573989-client-executive-'],
    ['broadcom.wd1.myworkdayjobs.com/External_Career/job/CA/Analyst_1'],
    ['careers.airbnb.com/positions/8933/?gh_jid=8933'],
    ['www.sofi.com/careers/job/490/'],['sofi.com/careers/job/490'],
  ];
  const seen=new Set();
  for(const [posting,slug] of cases){
    const url='https://'+posting;
    const hash=jobHash({url,title:'Analyst',profile:'Private'});
    assert.match(hash,/^#job\//);
    if(slug)assert.equal(hash,'#job/'+slug);
    assert.equal(readSharedJob(new URL('/'+hash,'https://test.example/account/?secret').hash).url,url);
    assert.ok(!seen.has(hash));
    seen.add(hash);
    assert.equal(jobHash({url,title:'Updated title'}),hash);
  }
});
test('links strip tracking and exclude private fields, credentials and unsupported hosts',()=>{
  const url='https://boards.greenhouse.io/example/jobs/8';
  assert.equal(jobHash({url:url+'?token=notpublic#fragment'}),jobHash({url}));
  assert.equal(jobHash({url:url+'?gh_jid=8&utm_source=private'}),jobHash({url}));
  assert.doesNotMatch(shareButton({url,title:'Private title',notes:'Private notes'}),/Private/);
  for(const invalid of ['javascript:alert(1)','https://boards.greenhouse.io.example/jobs/1',
    'https://jobs.lever.co:8443/company/role','https://foo:bar@jobs.lever.co/company/role',
    'https://sofi.com/login','https://jobs.lever.co/','https://boards.greenhouse.io/a/jobs/9?gh_jid=87']){
    assert.equal(jobHash({url:invalid}),'' ,invalid);
    assert.equal(shareButton({url:invalid}),'');
  }
  for(const bad of ['#job/greenhouse/../1','#job/greenhouse/acme/%ZZ','#job/other/https://evil.example',
      '#job/lever/a/1?token=private','#job/gh/@invalid/1','#job/gh/a/1#token','#job/archive/../../abc'])
    assert.equal(readSharedJob(bad)?.url,'');
  assert.equal(readSharedJob('#jobs'),null);
  assert.equal(readSharedJob('#home/job/123'),null);
});
test('archives use only a static snapshot ID',()=>{
  for(const job of jobs){
    const hash=jobHash({...job,archive:true});
    assert.equal(hash,'#job/archive/'+job.id);
    assert.equal(readSharedJob(hash).archive,job.id);
  }
});
test('native share, cancellation, clipboard and manual copy have distinct outcomes',async()=>{
  const url='https://hydrastack.vercel.app/#job/gh/example/8';
  const calls=[];
  const clipboard={writeText:async link=>calls.push(link)};
  const share=async data=>calls.push(data.url);
  const cancel=async()=>{throw new DOMException('cancel','AbortError')};
  const deny=async()=>{throw new DOMException('denied','NotAllowedError')};
  assert.equal(await shareJob(url,{share,clipboard}),'shared');
  assert.equal(await shareJob(url,{share:cancel,clipboard}),'cancelled');
  assert.equal(calls.length,1);
  assert.equal(await shareJob(url,{share:deny,clipboard}),'copied');
  assert.equal(await shareJob(url,{clipboard}),'copied');
  assert.equal(await shareJob(url,{clipboard:{writeText:deny}}),'manual');
  assert.equal(await shareJob(url,{}),'manual');
  assert.deepEqual(calls,[url,url,url]);
});
