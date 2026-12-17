import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs } from '../dist/data.mjs';
import { rankJobs, eligibility } from '../dist/core.mjs';
import { matchingFields, customerProfile } from '../dist/account/profile.mjs';

const details = { display_name: 'Fictional Student', career_goal: 'Explore a career', next_step: 'Research a role' };
const make = (id, fields) => customerProfile(id, { ...details, ...matchingFields(fields) });

test('two customer accounts rank the same research snapshot by their own saved inputs', () => {
  const marketing = make('a', { career_focus: 'Marketing & growth', skills: 'Marketing, Campaigns', preferred_location: 'Orange County', graduation_month: '2027-08' });
  const finance = make('b', { career_focus: 'Finance & business', skills: 'Finance, Excel, Forecasting', preferred_location: 'Inland Empire', graduation_month: '2027-08' });
  assert.notEqual(rankJobs(jobs, marketing)[0].id, rankJobs(jobs, finance)[0].id);
  assert.equal(marketing.skills.length, 2);
  assert.match(rankJobs(jobs, marketing)[0].reasons.join(' '), /overlaps with your profile/);
  assert.equal(marketing.id, 'account-a');
  assert.equal(finance.id, 'account-b');
  const reloaded = customerProfile('a', JSON.parse(JSON.stringify({...details, ...matchingFields({career_focus:'Marketing & growth',skills:'Marketing, Campaigns'})})));
  assert.deepEqual(reloaded.skills, marketing.skills);
});

test('legacy accounts have an unpersonalized profile until they enter matching fields', () => {
  const legacy = customerProfile('legacy', details);
  assert.equal(legacy.focus, 'Career exploration');
  assert.deepEqual(legacy.skills, []);
  assert.equal(legacy.graduation, '');
  const windowed = jobs.find(job => job.id === 'anduril-finance-data-2027');
  assert.doesNotMatch(eligibility(windowed, legacy), /mismatch/i);
  assert.ok(rankJobs([windowed], legacy)[0].score >= 0);
});

test('matching fields validate blank and oversized input without silently discarding skills', () => {
  const valid = matchingFields({career_focus:'Data & analytics', skills:' SQL, sql, Tableau ', preferred_location:'', graduation_month:''});
  assert.equal(valid.skills, 'sql, Tableau');
  for(const fields of [
    {career_focus:'',skills:'SQL'}, {career_focus:'Data & analytics',skills:' , '},
    {career_focus:'Data & analytics',skills:'X'.repeat(41)},
    {career_focus:'Data & analytics',skills:Array.from({length:21},(_,i)=>`Skill${i}`).join(',')},
    {career_focus:'Data & analytics',skills:'SQL',graduation_month:'2027-13'},
    {career_focus:'Data & analytics',skills:'SQL',preferred_location:'x'.repeat(181)},
    {career_focus:'other',custom_focus:' ',skills:'SQL'},
    {career_focus:'Engineering',skills:'SQL',work_mode:'Invalid'},
    {career_focus:'Engineering',skills:'SQL',start_month:'2027-23'}
  ]) assert.throws(() => matchingFields(fields));
});

test('custom student preferences survive storage and legacy writes only use supported columns',()=>{
  const fields=matchingFields({career_focus:'other',custom_focus:'Game art',skills:'Blender, Unity',
    preferred_location:'other',custom_location:'Seattle, Irvine',opportunity_type:'Internship',
    degree:'Animation',target_roles:'3D artist',industries:'Games',work_mode:'Hybrid',
    experience:'Built game environments',start_month:'June 2027'});
  const p=customerProfile('a',{...details,...fields});
  assert.deepEqual([p.focus,p.location,p.mode,p.roles,p.industries,p.availability,p.degree,p.experience,p.opportunity],
    ['Game art','Seattle, Irvine','Hybrid','3D artist','Games','2027-06','Animation','Built game environments','Internship']);
  assert.throws(()=>matchingFields(fields,false));
  assert.deepEqual(Object.keys(matchingFields({career_focus:'Data & analytics',skills:'SQL'},false)),
    ['career_focus','preferred_location','graduation_month','skills']);
});

test('graduation month accepts the ways people type it where there is no month picker', () => {
  const month = value => matchingFields({career_focus:'Data & analytics', skills:'SQL', graduation_month:value}).graduation_month;
  for (const [typed, stored] of [
    ['2027-06','2027-06'], ['2027-6','2027-06'], [' 2027/06 ','2027-06'], ['6/2027','2027-06'], ['06-2027','2027-06'],
    ['June 2027','2027-06'], ['Jun 2027','2027-06'], ['june, 2027','2027-06'], ['Sept. 2027','2027-09'], ['2027 May','2027-05'], ['','']
  ]) assert.equal(month(typed), stored, typed);
  assert.throws(() => month('May'), /Add the year/);
  for (const bad of ['2027-13', '13/2027', 'Ma 2027', 'Mayo 2027', 'soon', '1999-06', '2027'])
    assert.throws(() => month(bad), /year and month/, bad);
});
