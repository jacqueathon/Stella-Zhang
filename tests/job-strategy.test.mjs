import test from 'node:test';
import assert from 'node:assert/strict';
import {briefing} from '../dist/job-path.mjs';
import {installDetails} from '../dist/job-detail.mjs';

const jd='Responsibilities\n• Refresh weekly dashboards in SQL.\n• Use Power BI to compare channel results.\n• Own end-to-end paid media campaigns.\nPreferred qualifications\n• Use Python to manage data.';
const render=(description=jd,skills=['SQL'],other=['Python','Power BI'])=>
  briefing('Example','Performance Marketing Analyst',description,skills,{},Date.now(),other).html;
test('connects a matched task with larger decisions and a practical evidence gap',()=>{
  const html=render();
  assert.match(html,/How you could strategize for this role.*SQL.*may feel familiar.*Where you may take the lead.*campaign brief.*Power BI.*SQL.*rebuild one view in Power BI/s);
  assert.doesNotMatch(html,/Python|Your angle|weakness|you lack|will be easy/i);
  assert.doesNotMatch(render(jd,['Power BI'],['SQL']),/may feel familiar/);
});
test('distinguishes assisting a campaign from leading one and reports from campaign ownership',()=>{
  assert.match(render('Support the launch of a campaign.'),/Where you may contribute/);
  for(const desc of ['Support the launch of a campaign.','Own campaign reporting.','You will not lead any campaigns.',
    'Qualifications\nLead campaigns in a prior position.','Lead generation campaigns.','We lead campaigns worldwide.']){
    assert.doesNotMatch(render(desc),/Where you may take the lead/);
  }
  assert.match(render('You will prepare weekly reports and lead a campaign.'),/Likely day-to-day work.*Where you may take the lead/s);
});
test('recognises workflow ownership and offers a relevant work sample',()=>{
  assert.match(render('Own the strategy for integrating AI into marketing workflows.'),/automation in marketing.*errors introduced/);
  assert.match(render('Reconcile invoices using Excel. Own the quarterly budget.',['Excel']),/discrepancies.*two scenarios/);
});
test('no invented workload, skill gaps or injected markup',()=>{
  assert.match(render('Join our team.',[],[]),/scope is unclear/);
  assert.doesNotMatch(render('Join our team.',[],[]),/Evidence to strengthen|Likely day-to-day/);
  assert.doesNotMatch(render('Use <img> to compare data.',[],['<img>']),/<img>/);
  assert.doesNotMatch(render('Use PostgreSQL to analyse data.',[],['SQL']),/Evidence to strengthen/);
  assert.doesNotMatch(render(''),/How you could strategize/);
});
test('details keep profile comparisons local, skip held skills and skip gaps for empty profiles',async()=>{
  for(const [profileSkills,review_fields,expected] of [[['SQL'],[],[['SQL'],['Power BI']]],[[],[],[[],[]]],[['SQL'],['skills'],[[],[]]]]){
    let show,received;
    const panel={dataset:{job:'123'},open:true,matches:()=>true,querySelector:s=>s==='div'?{}:{setRole:(d,...args)=>{received=args;}}};
    const root={contains:()=>true,addEventListener:(e,fn)=>{show=fn;},removeEventListener:()=>{}};
    const close=installDetails(root,async payload=>{
      assert.deepEqual(payload,{listing_id:'123'});
      return {data:{description:jd,review_fields,analysis:{skills:['sql','power bi']}},profileSkills};
    });
    await show({target:panel});
    assert.deepEqual(received,expected);
    close();
  }
});
