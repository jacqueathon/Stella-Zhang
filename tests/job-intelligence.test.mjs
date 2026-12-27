import test from 'node:test';
import assert from 'node:assert/strict';
import {briefing} from '../dist/job-path.mjs';
import {activity,companyNote} from '../dist/job-intelligence.mjs';
const now=Date.parse('2026-12-26T10:00Z');
const story=(name='SpaceX',title='Operations Engineer, Paid Media (Starlink)',desc='Automate paid media reporting and measure campaign spend.',skills=['SQL','Python'])=>briefing(name,title,desc,skills,{},now);
test('connects dated news with the role, a hypothesis, a skill and a useful question',()=>{
  const {html,ask}=story();
  for(const part of ['TIKR','2026-12-15','Possible reason','may want','automation','SQL and Python','How you could strategize for this role','sign-ups','https://www.tikr.com/'])assert.ok(html.includes(part),part);
  assert.match(ask,/ad spend/);
  assert.doesNotMatch(html,/selected excerpts/i);
});
test('blocks stale, future and misattributed stories',()=>{
  assert.equal(companyNote('SpaceX','Starlink',now+130*86400000),null);
  assert.equal(companyNote('SpaceX','Starlink',now-25*86400000),null);
  assert.equal(companyNote('SpaceX','Falcon 9',now),null);
  assert.doesNotMatch(story('SpaceX Partners').html,/TIKR|280,000/);
  assert.doesNotMatch(story('Rivian and Volkswagen Group Technologies').html,/Starlink/);
});
test('explicit reasons take precedence and untrusted text is escaped',()=>{
  const {html}=story('No company','Test','This role is a backfill for a departing colleague.',['<script>']);
  assert.match(html,/Replacement/);
  assert.doesNotMatch(html,/Possible reason|<script>/);
  assert.match(story('Unknown','Other','Title only',[]).html,/No recent.*clear skill match/s);
});
test('only comparable observations can support a direction',()=>{
  const read=(days,employer='Firm')=>activity({days,employer},'Firm',now);
  assert.match(read([['2026-12-18',842],['2026-12-25',851]]),/steady.*9 more/);
  assert.match(read([['2026-12-18',30],['2026-12-25',20]]),/Fewer.*10 fewer/);
  assert.match(read([['2026-12-25',21]]),/One snapshot/);
  assert.equal(read([['2026-12-25',10]],'Other'),'');
  assert.equal(read([['2026-12-27',30]]),'');
  assert.equal(read([['2026-12-01',30]]),'');
});
test('tailors advice to the work and never infers a guaranteed opening from a contract',()=>{
  const s=story('Anduril Industries','2027 Brand Marketing Intern','Partner with Talent Acquisition on recruitment marketing.',[]);
  assert.match(s.html,/qualified applicants/);
  assert.match(s.ask,/attract/);
  assert.doesNotMatch(s.html,/your profile|guarantee/i);
  assert.match(story('The Trade Desk','Director of Growth Solutions','Guide technical pre-sales and discovery.').html,/advertisers/);
});

test('suggests examples without assuming a candidate has professional experience',()=>{
  const brief=story('Mach Industries','AI Platform Engineer','Improve retrieval and monitoring in production.',[]);
  assert.match(brief.html,/Can you think of a failure/);
  assert.match(brief.html,/production scales/);
  assert.doesNotMatch(brief.html,/in your experience|You’ve listed/);
});

test('a counterargument and a measurable check follow the short read',()=>{
  const {html}=story();
  assert.match(html,/z9-lead.*advertising dollar.*<details class="z9-analysis">.*organic demand.*group that saw no ads/s);
  assert.doesNotMatch(html,/<details[^>]* open/);
  const {html:account,ask}=story('The Trade Desk','Senior Account Executive','Manage a portfolio of advertiser clients.',[]);
  assert.match(account,/Q3 revenue.*advertisers.*between periods.*spend per customer/s);
  assert.match(ask,/new advertisers versus growth/);
});
test('limits inferences to relevant work and unexpired evidence',()=>{
  const other=story('The Trade Desk','Software Engineer','Deploy services.',[]);
  assert.doesNotMatch(other.html,/z9-lead|move spending between periods/);
  assert.match(other.html,/failed deployments/);
  const stale=briefing('The Trade Desk','Account Manager','Manage client accounts.',[],{},now+130*86400000);
  assert.doesNotMatch(stale.html,/Q3 revenue|z9-lead|advertisers/);
  assert.match(stale.html,/renewals/);
  assert.doesNotMatch(story('Unknown','Unknown','',[]).html,/z9-analysis|z9-lead/);
  assert.doesNotMatch(story('Rocket Lab','Systems Engineer','Test design changes.',[]).html,/overlapping deadlines/i);
});
test('confirmed reasons stay visible and no inferred reason supersedes them',()=>{
  const s=story('SpaceX','Paid Media (Starlink)','This role is a backfill. Measure campaign spend.',[]);
  assert.match(s.html,/Replacement/);
  assert.doesNotMatch(s.html,/Possible reason|team may want/);
});
