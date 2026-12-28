import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {development,reason,jobMilestones,jobPath} from '../dist/job-path.mjs';
import {listing} from '../dist/job-feed.mjs';
import {researchPanel} from '../dist/career-research.mjs';
import {releaseId} from '../dist/atlas-release.mjs';

const now=Date.parse('2026-12-26T10:00Z');
const source=JSON.parse(readFileSync(new URL('../dist/atlas-data.json',import.meta.url)));
const job={id:'rocketlab:123',company:'Rocket Lab',title:'Marketing Analyst',location:'Long Beach',
  skills:['sql'],checked:new Date(now).toISOString(),v:[],url:'https://boards.greenhouse.io/rocketlab/jobs/123'};

test('brief and live match follow the same sequence without starting a people search',()=>{
  const live=researchPanel({sources:[],jobs:[job],terms:{}},{roles:'Marketing Analyst',skills:['SQL']},now,true);
  for(const html of [live,listing({...job,employer:job.company}),listing({...job,id:null,employer:job.company,remoteText:'Remote'})]){
    const labels=['Role details','Why is this role open?','Company hiring outlook','What to do next','Who to contact','Potential Marketing manager','Alumni','Recruiter','data-action="job-network"'];
    let last=-1;
    for(const label of labels){
      const position=html.indexOf(label);
      assert.ok(position>last,label);
      last=position;
    }
    assert.match(html,/data-employer="Rocket Lab" data-role="Marketing Analyst"/);
    assert.doesNotMatch(html,/data-lookup=|<hs-wave-summary/);
  }
});
test('require explicit vacancy evidence, escape quotes and decline conflicting explanations',()=>{
  const added='This position is newly created to support <growth>.';
  const fill='This role is a backfill for a departing colleague.';
  assert.match(reason(added),/New role.*&lt;growth&gt;/);
  assert.match(reason(fill),/Replacement/);
  for(const text of [added+' '+fill,'This role may be a backfill.','The firm is expanding.',
    'This role is not a backfill.','This role replaces manual spreadsheets.',''])
    assert.match(reason(text),/unconfirmed/);
});
test('separate vacancy claims from company evidence, dates and regional observations',()=>{
  assert.equal(releaseId,null);
  assert.match(development(source,'Rocket Lab',[],now),/NASA.*[\s\S]*nasa.gov[\s\S]*unconfirmed/);
  assert.match(development(source,'DoorDash',[],now),/100 ads.*104/);
  assert.match(development(source,'DoorDash',[],now+35*86400000),/No recent/);
  assert.match(development(source,'Rocket Lab Services',[],now),/No recent/);
  const bad={id:'Reviewed headline',published:'2026-12-23',fact:'<script>',url:'javascript:alert(1)'};
  assert.match(development({},'Example',[bad],now),/No recent/);
  assert.match(development({},'Example',[{...bad,url:'https://example.com'}],now),/&lt;script&gt;/);
});

import {timeline,waveSummary} from '../dist/intel.mjs';
test('job outlook replaces the search planner with company-specific dated milestones',()=>{
  const html=jobPath(job);
  assert.doesNotMatch(html,/Search planner|<hs-dossier|<hs-company-story/);
  assert.match(html,/data-wave-slot[\s\S]+data-job-timeline[\s\S]+What to do next/);
  const story=timeline(jobMilestones(source,'DoorDash','Associate',now));
  assert.match(story,/19 Dec 2026[\s\S]+100 distinct listings[\s\S]+24 Dec 2026[\s\S]+104 distinct listings/);
  assert.doesNotMatch(story,/Rocket Lab/);
  assert.match(timeline(jobMilestones({},'Rocket Lab','Analyst',now)),/NASA/);
  assert.match(timeline(jobMilestones({},'Unknown','Analyst',now)),/No dated evidence/);
});
test('compact job forecasts keep the probabilities, caveat and missing states',()=>{
  const feed={as_of:new Date(now).toISOString(),rows:[.36,.49,.85,.82].map((probability,i)=>({
    employer:'DoorDash',year:2027,quarter:i+1,probability,samples:13
  }))};
  const html=waveSummary({},'DoorDash',feed,'',now,true);
  assert.deepEqual(html.match(/\d+%/g),['36%','49%','85%','82%']);
  assert.doesNotMatch(html,/Low confidence/);
  assert.match(html,/limited posting history/);
  assert.match(waveSummary({},'DoorDash',feed,'',now),/Low confidence/);
  assert.match(waveSummary({},'Other',feed,'',now,true),/Insufficient data/);
});
