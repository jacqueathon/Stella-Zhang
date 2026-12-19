import test from 'node:test';
import assert from 'node:assert/strict';
import {contactsFor,message,networkButton,searchLinks,teamFor} from '../dist/job-network.mjs';
import {listing} from '../dist/job-feed.mjs';
import {buildNetwork} from '../dist/social-capital.mjs';

test('role searches include employer and adjustable team, alumni search spans teams',()=>{
  const team=teamFor('Marketing Analyst');
  const {linkedin,web}=searchLinks('Smith & Co',team,'manager');
  assert.equal(new URL(linkedin).hostname,'www.linkedin.com');
  assert.match(new URL(linkedin).searchParams.get('keywords'),/Smith & Co.*Marketing.*director/);
  assert.match(new URL(web).searchParams.get('q'),/^site:linkedin.com\/in\//);
  const q=new URL(searchLinks('Smith & Co',team,'alumni').linkedin).searchParams.get('keywords');
  assert.match(q,/UC Irvine/);
  assert.doesNotMatch(q,/Marketing/);
});
test('company matches are exact after normalisation and role ownership is tentative',()=>{
  const contacts=buildNetwork(['Analyst','Director of Marketing','Recruiter','Product Manager','Marketing Director'].map((title,i)=>({
    first:'Test'+i,last:'Sample',title,company:i===4?'Atlas Labs':'Atlas Inc',url:'https://www.linkedin.com.example.org/in/other'
  }))).people;
  const rows=contactsFor('Atlas','Marketing',[...contacts,...contacts]);
  assert.equal(rows.length,4);
  assert.equal(rows[0].reason,'Possible team lead');
  assert.equal(rows[1].kind,'recruiter');
  assert.equal(rows.filter(x=>x.kind==='manager').length,1);
  assert.ok(rows.every(x=>!x.url));
});
test('feed and demo buttons escape external data',()=>{
  const job={title:'" onclick="alert(1)',employer:'A <svg>',url:'https://jobs.lever.co/acme/job'};
  const html=listing(job);
  assert.match(html,/data-action="job-network"/);
  assert.doesNotMatch(networkButton(job),/<svg>|" onclick="/);
  assert.equal(networkButton({title:'Analyst'}),'');
});
test('coffee chat uses the selected profile, job, contact type and topic without sending',()=>{
  const input={company:'Atlas',name:'Sam',role:'Analyst',kind:'manager',background:'I’m Kai'};
  const draft=message(input);
  for(const item of ['Hi Sam','I’m Kai','Analyst','Atlas','15-minute'])assert.ok(draft.includes(item));
  assert.doesNotMatch(draft,/UCI/);
  assert.match(message({...input,kind:'alumni'}),/path from UCI/);
  assert.match(message({...input,topic:'your first project'}),/your first project/);
  assert.ok(message({...input,short:true}).length<=200);
});

import {researchPanel} from '../dist/career-research.mjs';
test('live results expose networking with the right employer and role',()=>{
  const checked=new Date().toISOString();
  const job={id:'figma:2',title:'Marketing Associate',company:'Figma',location:'Irvine, CA',
    skills:[],v:[0,10000],checked,url:'https://boards.greenhouse.io/figma/jobs/2'};
  const data={terms:{marketing:[0,10000]},sources:[{company:'Figma',checked,count:1}],jobs:[job]};
  assert.match(researchPanel(data,{goal:'marketing'},Date.now(),true),/data-employer="Figma" data-role="Marketing Associate"/);
});
