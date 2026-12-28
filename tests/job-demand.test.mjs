import test from 'node:test';
import assert from 'node:assert/strict';
import {listing} from '../dist/job-feed.mjs';
import {jobPath} from '../dist/job-path.mjs';
import {reportBody,opportunity,requestReport} from '../dist/job-demand.mjs';

const row={id:'abc',employer:'Company',title:'Analyst',url:'https://jobs.lever.co/company/abc'};
test('only identified feed jobs get a separate request control, hidden until available',()=>{
  const markup=listing(row,()=>'<button>Save job</button>');
  assert.match(markup,/Save job/);
  assert.match(markup,/z12-request" hidden/);
  assert.match(markup,/data-action="request-report"/);
  assert.doesNotMatch(listing({...row,id:null},()=>''),/request-report/);
  assert.doesNotMatch(jobPath({...row,reportSlot:'injected'}),/injected|request-report/);
});
test('only queue after a successful save in the same view',async()=>{
  const calls=[];
  const send=()=>calls.push('send');
  await requestReport(async()=>false,send);
  await assert.rejects(requestReport(async()=>{throw Error()},send));
  await requestReport(async()=>{calls.push('saved');return true},send);
  assert.deepEqual(calls,['saved','send']);
});
test('show a shared posting interpretation, escape model text and keep fallbacks',()=>{
  assert.match(opportunity('A','B','Manage inventory management',null,'').html,/inventory management/);
  const brief=opportunity('A','B','D',{context:'<img>',question:'Example?'},'');
  assert.match(brief.html,/&lt;img&gt;/);
  assert.equal(brief.ask,'Example?');
});
test('render only reviewed content, escape profile fields and expose cancellation',()=>{
  const report={fit:'<script>example</script>'};
  const held=reportBody({state:'review',report},'x');
  assert.doesNotMatch(held,/example/);
  assert.match(held,/report-remove/);
  assert.match(reportBody({state:'ready',report},'x'),/&lt;script&gt;/);
  assert.match(reportBody({state:'stale'},'x'),/expired/);
});

test('feature launches are not recruiting because of an accommodation footer',()=>{
  const description='Support go-to-market planning for new features. Assist with campaign briefs. For accommodations contact your Talent Acquisition Partner.';
  const story=opportunity('Example','Product Marketing Intern',description,null,'');
  assert.match(story.html,/feature/);
  assert.match(story.ask,/launch|feature/);
  assert.doesNotMatch(story.html,/applicant|recruit|interview|profile/i);
});
test('keep thin stories short and distinguish a stated reason from an interpretation',()=>{
  const thin=opportunity('Example','Analyst','',null,'');
  assert.doesNotMatch(thin.html,/scattered data|decision|expansion|profile/i);
  const rich=opportunity('Example','Analyst','Build dashboards for monthly reporting.',null,'<strong>Replacement</strong>');
  assert.match(rich.html,/dashboard/i);
  assert.match(rich.html,/Replacement/);
});
test('live matches and remote listings can tell the same story without a profile',()=>{
  for(const source of ['excerpt','remoteText']){
    const html=jobPath({...row,[source]:'Support feature launches and go-to-market campaigns. <script>bad()</script>'});
    assert.match(html,/feature launches/);
    assert.doesNotMatch(html,/<script>/);
  }
});
test('separate dated company context from the hiring cause and skip expired facts',()=>{
  const read=date=>opportunity('Rocket Lab','Flight Engineer','Design and validation for a launch.',null,'',Date.parse(date)).html;
  assert.match(read('2026-12-27'),/rocketlabcorp.com.*unconfirmed/s);
  assert.doesNotMatch(read('2027-06-01'),/rocketlabcorp.com/);
});
test('do not mistake the company mission or benefits for job duties',()=>{
  const story=opportunity('Example','Coordinator','We manage inventory and shipments. Key responsibilities: Coordinate timelines with stakeholders.\nBenefits\nTraining and procurement.',null,'');
  assert.match(story.html,/schedule/);
  assert.doesNotMatch(story.html,/inventory|procurement/);
});

test('a shared interpretation needs two duties, without inventing a hiring cause',()=>{
  const read=description=>opportunity('Firm','Manufacturing Engineer',description,null,'');
  const both=read('Responsibilities: Build tooling for assembly. Reduce cycle time on the production line.');
  assert.match(both.html,/repeatable/);
  assert.match(both.ask,/station/);
  for(const text of ['Build tooling.','Build tooling.\nRequirements\nExperience reducing cycle time.',
    'We cut cycle time.\nResponsibilities: Build tooling.','Build tooling. Do not manage cycle time.']){
    assert.doesNotMatch(read(text).html,/repeatable/);
  }
});
test('specific work takes priority over broad engineering and verified reports still win',()=>{
  const input=['Firm','Embedded Software Engineer','Write firmware and debug hardware in the lab.'];
  assert.match(opportunity(...input,null,'').html,/hardware and software/);
  const reviewed=opportunity(...input,{context:'Reviewed story',question:'Reviewed?'},'');
  assert.doesNotMatch(reviewed.html,/hardware and software/);
  assert.equal(reviewed.ask,'Reviewed?');
});
test('recruiting and sourcing are interpreted in their own context',()=>{
  const text='Source candidates and partner with hiring managers to plan interviews.';
  assert.match(opportunity('Firm','Technical Recruiter',text,null,'').html,/shortlist/);
  assert.doesNotMatch(opportunity('Firm','Buyer',text,null,'').html,/shortlist/);
});
test('a list of isolated keywords does not establish a business problem',()=>{
  const story=opportunity('Firm','Thermal Engineer','Analysis. Test.',null,'');
  assert.doesNotMatch(story.html,/thermal model/i);
});
test('the paired signals must include work in the posting, not the hiring footer',()=>{
  const story=opportunity('Firm','Technical Recruiter','Source candidates for open positions. For accommodations contact hiring managers.',null,'');
  assert.doesNotMatch(story.html,/shortlist/);
});
test('a technical recruiter hires for a discipline rather than performing it',()=>{
  const story=opportunity('Firm','Technical Recruiter, Software/Hardware',
    'Build the recruiting funnel for embedded hardware. Calibrate candidate profiles with hiring managers.',null,'');
  assert.match(story.html,/shortlist/);
  assert.doesNotMatch(story.html,/debugging/);
});
