import test from 'node:test';
import assert from 'node:assert/strict';
import {skillGroups,roleSummary} from '../dist/standard-brief.mjs';

test('Overview takes at most two responsibilities without turning perks or qualifications into duties',()=>{
  const lines=['We make software for analysts.','Key responsibilities',
    'Build sales dashboards for regional managers.','Analyze weekly order trends.',
    'Create new metrics for operations.','Qualifications','Use Excel for at least two years.'];
  assert.equal(roleSummary(lines),'Build sales dashboards for regional managers. Analyze weekly order trends.');
  assert.equal(roleSummary(['Responsibilities','Work with the sales team on weekly metrics','Benefits','Use our employee discount.']),
    'Work with the sales team on weekly metrics.');
});

test('A short posting can supply a duty without a heading. Missing evidence stays empty',()=>{
  assert.equal(roleSummary(['We are hiring. Build an internal tool to reconcile orders.']),
    'Build an internal tool to reconcile orders.');
  assert.equal(roleSummary(['We are an equal opportunity employer.','Apply now at https://example.org.']),'');
  assert.equal(roleSummary([]),'');
});

test('Mentioned skills use exact normalized matches and retain recognisable names',()=>{
  assert.deepEqual(skillGroups(['sql','SQL','power bi','python','Tableau'],{skills:[' SQL ','tableau','Java']}),
    {shared:['SQL','Tableau'],review:['Power BI','Python']});
  assert.deepEqual(skillGroups(['JavaScript','   '],{skills:['Java']}),{shared:[],review:['JavaScript']});
  assert.deepEqual(skillGroups([],{}),{shared:[],review:[]});
});
