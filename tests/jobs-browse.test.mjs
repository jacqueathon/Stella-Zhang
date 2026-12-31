import test from 'node:test';
import assert from 'node:assert/strict';
import {researchPanel} from '../dist/career-research.mjs';
import {matchHeader} from '../dist/hissy/workspace.mjs';
import {listing} from '../dist/job-feed.mjs';

const role={
  id:'figma:123',company:'Figma',title:'Marketing Analyst',location:'Irvine',
  checked:'2026-12-29T00:00:00Z',skills:['sql','excel','tableau','python'],v:[],
  url:'https://boards.greenhouse.io/figma/jobs/123'
};
const bookmark=()=>'<button>Save job</button>';
function panel(job,skills,options={compact:true,checked:"Dec 29"}){
  const index={sources:[{company:job.company,checked:job.checked,count:1}],jobs:[job],terms:{}};
  return researchPanel(index,{roles:job.title,skills},Date.parse(job.checked),true,bookmark,matchHeader,options);
}

test('My matches previews shared skills in profile order and keeps full evidence in the brief',()=>{
  const html=panel(role,['Excel','Power BI','SQL','Python','Tableau']);
  const [card,brief]=html.split('<details class="z-match" data-match-url="'+role.url+'">');
  assert.ok(brief,'The board listing retains its URL for catalogue reconciliation');
  assert.match(card,/<h2>1 match<\/h2>/);
  assert.match(card,/Last checked/);
  assert.match(card,/Skills mentioned<\/span>Excel · SQL · Python \+1/);
  assert.doesNotMatch(card,/Power BI|Tableau/);
  assert.match(brief,/Skills mentioned: excel, sql, python, tableau/);
  assert.equal(html.match(/Save job/g).length,1);
});

test('A title-only match shows the actual reason and escapes the original title',()=>{
  const card=panel({...role,title:'Marketing Analyst <test>'},['Power BI']).split('<details class="z-match"')[0];
  assert.match(card,/Why it fits<\/span>Target title: Marketing Analyst (?:&#60;|&lt;)test(?:&#62;|&gt;)/);
  assert.doesNotMatch(card,/<test>|Skills mentioned|Power BI/);
});

test('Both lists preserve the shared employer markup, distinct sources and controls',()=>{
  const matches=panel(role,['SQL']);
  const feed=listing({...role,employer:role.company,observed:role.checked},bookmark);
  for(const html of [matches,feed]){
    assert.match(html,/<span>Figma<\/span>\s*<h3><button type="button" class="atlas-title">Marketing Analyst<\/button>/);
    assert.match(html,/<summary>Job brief<\/summary>/);
    assert.match(html,/data-role-state.*role="status"/);
    assert.match(html,/data-role-summary/);
    assert.match(html,/data-role-body/);
    assert.match(html,/data-role-contact/);
    assert.equal(html.match(/Save job/g).length,1);
  }
  assert.match(matches,/Board checked/);
  assert.match(feed,/Last seen/);
  assert.doesNotMatch(feed,/match-evidence/);
});

test('Hissy keeps the original matches markup unless the Standard layout is requested',()=>{
  const original=panel(role,['SQL'],{});
  assert.match(original,/<h2>Roles to consider<\/h2>/);
  assert.doesNotMatch(original,/match-evidence|Last checked/);
  assert.match(original,/Board checked/);
  assert.match(original,/Skills mentioned: sql/);
});
