import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateStudents} from './student-matrix.mjs';
import {recommend} from '../dist/career-research.mjs';
import {compareRole} from '../dist/career-coach.mjs';

const results=await evaluateStudents();
assert.equal(results.length,40);
for(const {profile,matches} of results){
  test(profile.name+' / '+profile.focus+' / '+profile.opportunity+': five matches and interview prompts',()=>{
    assert.equal(matches.length,5);
    assert.equal(new Set(matches.map(m=>m.source)).size,5);
    const targets=profile.roles.split(', ');
    if(profile.roles)assert.ok(matches.some(m=>targets.includes(m.title)),profile.roles);
    if(profile.opportunity==='Internship')assert.equal(matches[0].title,profile.roles);
    for(const m of matches){
      assert.ok(m.field,m.title);
      assert.ok(!m.senior,m.title);
      if(profile.opportunity==='Full-time')assert.doesNotMatch(m.title,/\bIntern\b/);
      assert.ok(m.action && m.rendered && m.named,m.title);
      assert.ok(m.taskSkill && m.supportedSkills,m.question);
      assert.ok(m.evidence,m.proof.join(' '));
      const denied=profile.experience.match(/never used (.+)\./)?.[1];
      if(denied)assert.ok(!m.known.some(k=>k.toLowerCase()===denied.toLowerCase()));
      const demonstrated=m.tools.find(skill=>profile.experience.startsWith('Applied '+skill+' '));
      if(demonstrated){
        assert.ok(m.proof.some(line=>line.startsWith('Applied '+demonstrated+' ')));
        assert.ok(m.question.includes('a time you used '+demonstrated+'.'),m.question);
      }
      if(m.question.includes('a time you used'))assert.ok(m.proof.length);
      if(m.question.includes('get up to speed'))assert.ok(m.gaps.some(g=>m.question.includes('with '+g+' for ')));
    }
  });
}

test('Seniority is a preference: an explicit senior target can still lead and carries a caution',()=>{
  const checked=new Date().toISOString();
  const jobs=['Senior Research Analyst','Research Analyst'].map((title,i)=>({
    id:'figma:'+i,url:'https://job-boards.greenhouse.io/figma/jobs/'+i,checked,
    location:'Seattle',company:'Fixture',title,v:[],skills:[],excerpt:'Full-time. Fully remote.'
  }));
  const profile={opportunity:'Full-time',graduation:'2027-06',mode:'Remote',roles:'Research Analyst'};
  assert.equal(recommend({terms:{},jobs},profile)[0].job.title,'Research Analyst');
  const [first]=recommend({terms:{},jobs},{...profile,roles:'Senior Research Analyst'});
  assert.equal(first.job.title,'Senior Research Analyst');
  assert.match(first.cautions.join(' '),/seniority/);
});

test('Communication remains usable alone; a missing concrete skill gets a learning prompt',()=>{
  const model={terms:{},skills:['communication','sql']};
  const p={skills:['Communication']};
  assert.match(compareRole(model,p,'Clear communication required.').question,/use Communication/);
  const prep=compareRole(model,p,'Strong communication required. Use SQL for reporting.');
  assert.match(prep.question,/get up to speed with SQL/);
  assert.deepEqual(prep.known,['Communication']);
});
