import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {careerPaths,compareRole,skillSuggestions,relevant,outreach,nextSteps,skillPatterns} from '../dist/career-coach.mjs';
import {people} from '../dist/data.mjs';
import {connectionDraft,followupDraft} from '../dist/core.mjs';

const model=JSON.parse(readFileSync(new URL('../dist/career-model.json',import.meta.url)));
const analyst={goal:'Data analyst',skills:['SQL','Tableau'],experience:'Built dashboards using SQL.'};
test('cross-posting skills count unique records, keep sources and distinguish unlisted skills',()=>{
  const a={id:'a',excerpt:'SQL SQL SQL and Python and Tableau'},b={id:'b',excerpt:'Python and SQL'};
  const groups=skillPatterns(model,analyst,[a,b,a]);
  assert.equal(groups.length,2);
  assert.deepEqual(groups.find(x=>x.skill==='SQL').sources,[a,b]);
  assert.equal(groups.find(x=>x.skill==='SQL').listed,true);
  assert.equal(groups.find(x=>x.skill==='Python').listed,false);
});
test('semantic retrieval handles synonyms, rejects unrelated records and keeps rare literal terms',()=>{
  const fixture={terms:{database:[1,0],sql:[1,0],marketing:[0,1]}};
  assert.deepEqual(relevant(fixture,'database',['SQL','marketing'],x=>x).map(x=>x.item),['SQL']);
  assert.equal(relevant(fixture,'COBOL',['COBOL developer'],x=>x).length,1);
  assert.deepEqual(relevant(fixture,'unrelated',['marketing'],x=>x),[]);
  assert.deepEqual(relevant(fixture,'',['marketing'],x=>x),[]);
});

test('bundled model ranks different practice paths and does not make up an unsupported path',()=>{
  assert.equal(careerPaths(model,analyst)[0].title,'Data analyst');
  assert.equal(careerPaths(model,{goal:'Software engineer',skills:['JavaScript']})[0].title,'Software engineer');
  assert.deepEqual(careerPaths(model,{goal:'xyzzyx'}),[]);
});

test('skill review returns explicit terms only, ignores existing skills and respects boundaries',()=>{
  const p=structuredClone(analyst);
  const result=skillSuggestions(model,p,'Used SQL and JavaScript. An excellent Power BI project.');
  assert.ok(result.includes('JavaScript'));
  assert.ok(result.includes('Power BI'));
  assert.ok(!result.includes('Java') && !result.includes('Excel') && !result.includes('SQL'));
  assert.deepEqual(p,analyst);
});

test('role comparison separates shared terms, missing terms and original supporting sentences',()=>{
  const text='Built Python charts for a campus project.';
  const result=compareRole(model,analyst,'SQL Python and AWS engineer',text);
  assert.ok(result.known.includes('SQL') && result.known.includes('Python'));
  assert.ok(result.gaps.includes('AWS'));
  assert.ok(result.proof.includes(text));
  assert.ok(result.proof.every(line=>[text,analyst.experience].includes(line)));
  assert.deepEqual(compareRole(model,{skills:[]},'SQL').proof,[]);
});

test('planner respects deadlines before similarity and suppresses completed leads and duplicate projects',()=>{
  const idea=careerPaths(model,analyst)[0].project;
  const state={leads:{old:{stage:'Completed'},current:{stage:'Waiting',notes:'Check the role'}},
    tasks:[{id:'1',title:'Data analyst SQL',due:'',priority:'High'},
      {id:'2',title:'Call advisor',due:'2026-09-02',priority:'Low'},
      {id:'3',completed:true,title:idea},{id:'4',title:'Generic',priority:'High',due:''}]};
  const saved=structuredClone(state);
  const plan=nextSteps(model,analyst,state,id=>({title:id,type:'job'}),'2026-09-03');
  assert.deepEqual(plan.queue.map(x=>x.task.id),['2','1','4']);
  assert.equal(plan.queue[0].timing,'Overdue');
  assert.match(plan.ideas[0].title,/current.*Check the role/);
  assert.ok(plan.ideas.every(x=>x.title!==idea && !x.title.includes('old')));
  assert.deepEqual(state,saved);
});

test('drafts with missing school information stay within limits and omit invented credentials',()=>{
  const p={...analyst,name:'Sam',roles:'Financial analyst',focus:'Finance',degree:'',university:''};
  const contact=people[0],result=outreach(model,p,contact);
  assert.match(result.note,/Financial analyst/);
  assert.ok(result.note.length<=200);
  assert.equal(result.questions.length,3);
  for(const draft of [result.note,result.follow,connectionDraft(contact,p),followupDraft(contact,p)])
    assert.doesNotMatch(draft,/studying  at|undefined/);
});
