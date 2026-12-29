import test from 'node:test';
import assert from 'node:assert/strict';
import {jobsNav} from '../dist/jobs-nav.mjs';
import {routeForHistory} from '../dist/dashboard-history.mjs';
import {jobDetail} from '../dist/job-detail.mjs';
import {listing} from '../dist/job-feed.mjs';
import {listingBrief,renderIntel} from '../dist/intel.mjs';
import {readFileSync} from 'node:fs';

test('Jobs shows the four visible destinations with one selected tab',()=>{
  const tabs=['live','feed','companies','jobs'];
  for(const key of tabs){
    const html=jobsNav(key);
    assert.equal(html.match(/aria-pressed="true"/g).length,1);
    assert.deepEqual([...html.matchAll(/data-tab="([^"]+)"/g)].map(match=>match[1]),tabs);
    assert.ok(html.includes('data-tab="'+key+'"\n    class="active"'));
    assert.match(html,/Z2\.0ai/);
  }
});
test('history still recognises the company package without a Jobs button',()=>{
  assert.equal(routeForHistory({view:'jobs',jobTab:'package'}).jobTab,'package');
  const html=jobsNav('package');
  assert.doesNotMatch(html,/data-tab="package"|Target a company|aria-pressed="true"/);
  assert.match(html,/data-tab="jobs"[^>]*>Archive</);
  const app=readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(app,/Target a company/i);
});
test('only Company insights hosts the standalone employer browser, outside the navigation',()=>{
  const directory='<hydra-intel-directory hidden></hydra-intel-directory>';
  const insights=jobsNav('companies');
  assert.equal(insights.split(directory).length,2);
  assert.ok(insights.indexOf(directory)>insights.indexOf('</header>'));
  for(const tab of ['feed','live','jobs','package'])assert.doesNotMatch(jobsNav(tab),/hydra-intel-directory/);
  const feed=readFileSync(new URL('../dist/job-feed.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(feed,/hydra-intel-directory/);
  const job=listing({id:'1',title:'Engineer',employer:'Rocket Lab',url:'https://jobs.lever.co/rocketlab/1'});
  assert.match(job,/<hydra-intel hidden employer="Rocket Lab"><\/hydra-intel>/);
});

test('Company insights introduces the browser inline without changing the job tabs',()=>{
  const html=jobsNav('companies');
  const guide=html.slice(html.indexOf('</header>'),html.indexOf('<hydra-intel-directory'));
  assert.equal(guide.split('class="insights-guide"').length,2);
  assert.match(guide,/role="note"/);
  assert.match(guide,/class="insights-mascot" aria-hidden="true"><svg/);
  assert.match(guide,/hiring patterns/);
  assert.doesNotMatch(guide,/<(?:dialog|button|details|input|a)\b|autofocus/);
  for(const key of ['feed','live','jobs','package'])assert.doesNotMatch(jobsNav(key),/insights-guide/);
});

test('skills are observations, not a score, and original wording remains available',()=>{
  const data={description:'Full text',facts:{skills:['SQL','sql','Excel'],pay:'$50 per hour',sponsorship:'Check eligibility'}};
  const html=jobDetail(data,['SQL']);
  assert.match(html,/1 skill matches your profile/);
  assert.match(html,/\$50 per hour.*Check eligibility.*<details.*Read full job description.*Full text/s);
  assert.doesNotMatch(jobDetail(data),/matches your profile|0%/);
  assert.match(listing({id:'1',title:'Test',employer:'Example',url:'https://jobs.lever.co/a/1'}),/Job brief.*Company hiring outlook/s);
});
test('company shortcut only appears when browsing is available and counts require fresh observations',()=>{
  const source=JSON.parse(readFileSync(new URL('../dist/atlas-data.json',import.meta.url)));
  assert.doesNotMatch(renderIntel(source),/data-company-jobs/);
  assert.match(renderIntel(source,{canBrowse:true}),/data-company-jobs data-action="jobtab" data-tab="feed"/);
  const now=Date.now(),data={observed:new Date(now).toISOString(),titles:[['Analyst',3],['Manager',2]]};
  assert.equal(listingBrief('Example',data,now).countListings,5);
  assert.equal(listingBrief('Example',data,now+49*3600000),null);
});

import {showNetwork} from '../dist/job-network.mjs';
test('job networking branding stays local to Jobs',()=>{
  const panel={querySelector:()=>({}),querySelectorAll:()=>[]};
  for(const inJobs of [true,false]){
    let html;
    showNetwork({querySelector:()=>panel},(_,body,title)=>{html=body+title},
      {employer:'Example',role:'Analyst'}, {},[],null,inJobs);
    assert.match(html,inJobs?/Z2\.0ai · Networking/:/HydraStack · Networking/);
    assert.doesNotMatch(html,inJobs?/HydraStack/:/Z2\.0ai/);
  }
});
