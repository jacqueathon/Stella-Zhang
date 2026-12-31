import test from 'node:test';
import assert from 'node:assert/strict';
import {sectionsForReview, reviewOptions, draftEdits} from '../dist/account/resume-review.mjs';
import {readResumeFile, resumeDocx} from '../dist/company-docx.mjs';
import {parseResume} from '../dist/company-package.mjs';
import {matchingFields} from '../dist/account/profile.mjs';

const sample = `Sample Student
student@example.test | Irvine, CA
EDUCATION
UC Irvine	2023 - 2026
MS Business Analytics
EXPERIENCE
Store assistant
ACADEMIC PROJECTS
Demand forecast
• Compared held-out sales with forecasts.
• https://github.com/example/private
Neighborhood map
• Mapped travel times on a city grid.
SKILLS
Python, SQL, Excel`;
const options = async text => reviewOptions(await sectionsForReview(text));
const field = (value='',maxLength=120) => ({value,maxLength});
const basic = () => ({university:field(),degree:field(),experience:field('Work already entered',800),skills:field('Excel',400)});
const choice = (field,value) => ({field,value});

test('same suggestions from text and DOCX, without contacts, unrelated work or skill lists',async()=>{
  const text=await readResumeFile('example.docx',resumeDocx(parseResume(sample)));
  const expected={university:['University of California, Irvine'],degree:['MS Business Analytics'],
    experience:['Demand forecast Compared held-out sales with forecasts.','Neighborhood map Mapped travel times on a city grid.']};
  assert.deepEqual(await options(sample),expected);
  assert.deepEqual(await options(text),expected);
  assert.deepEqual(await options('SKILLS\nSQL\nEXPERIENCE\nProduct manager'),{university:[],degree:[],experience:[]});
});

test('deduplicates, bounds output and keeps education and projects apart',async()=>{
  const suggestions=await options('Education\nUC Irvine | MBA\nUCI\nMBA\nPersonal Projects:\n' +
    Array.from({length:30},(_,i)=>'Forecast '+i).join('\n')+'\nCertifications\nProject Management');
  assert.deepEqual(suggestions.university,['University of California, Irvine']);
  assert.deepEqual(suggestions.degree,['MBA']);
  assert.equal(suggestions.experience.length,5);
  assert.equal(suggestions.experience[0],'Forecast 0');
});

test('only explicitly selected and edited values reach existing matching fields',()=>{
  const fields=basic(), before=structuredClone(fields);
  assert.deepEqual(draftEdits(fields,[]),{});
  const changes=draftEdits(fields,[choice('degree','MS Analytics'),choice('experience','Forecasts'),
    choice('experience',' forecasts '),choice('skills','Python'),choice('phone','555')]);
  assert.deepEqual(changes,{degree:'MS Analytics',experience:'Work already entered\nForecasts'});
  assert.deepEqual(fields,before);
  const profile=matchingFields({career_focus:'Data & analytics',skills:'Excel',...changes});
  assert.equal(profile.experience,changes.experience);
  assert.equal(profile.skills,'Excel');
  assert.equal(profile.degree,'MS Analytics');
});

test('never overwrites or partially applies over-long, stale, disabled or conflicting choices',()=>{
  const fields=basic();
  fields.degree.value='Current degree';
  assert.throws(()=>draftEdits(fields,[choice('degree','Different')]),/existing/);
  assert.throws(()=>draftEdits(fields,[choice('university','A'),choice('university','B')]),/only one/);
  assert.throws(()=>draftEdits(fields,[choice('university','UCI'),choice('experience','a'.repeat(800))]),/space/);
  assert.throws(()=>draftEdits(fields,[choice('experience','  ')]),/value/);
  assert.equal(fields.university.value,'');
  fields.experience.disabled=true;
  assert.deepEqual(draftEdits(fields,[choice('experience','Skip this')]),{});
});

test('inline skills, contact lines and other sections do not become projects',async()=>{
  const suggestions=await options('Education\nUC Irvine, MBA\nSelected Projects\n• Travel map\n• Price index\n• me@example.com\nTechnical Skills: Python, R\nSQL\nVolunteer Experience\nTutor');
  assert.deepEqual(suggestions,{university:['University of California, Irvine'],degree:['MBA'],experience:['Travel map','Price index']});
});

test('reset or a replacement file discards pending suggestions',async()=>{
  const {installSchoolPicker}=await import('../dist/account/schools.mjs');
  const file={labels:[{replaceChildren(text,node){assert.equal(node,file);assert.match(text,/docx/)}}]}, out={textContent:'', replaceChildren(){this.textContent=''}};
  const summary={},help={},result={setAttribute(){}};
  const tools={querySelector:s=>s==='summary'?summary:help,after:p=>assert.equal(p,result)};
  const controls={'school-file':file,'school-options':out,'school-tools':tools,'school-source':{}};
  const reset=installSchoolPicker({querySelector:s=>controls[s.slice(1)],ownerDocument:{createElement:()=>result}});
  assert.equal(file.accept,'.txt,.docx');
  assert.match(summary.textContent,/education and projects/);
  assert.match(help.textContent,/stays on this device/);
  let done;
  file.files=[{name:'old.txt',size:10,text:()=>new Promise(resolve=>{done=resolve})}];
  const pending=file.onchange();
  file.files=[{name:'other.bin',size:12}];
  await file.onchange();
  const warning=out.textContent;
  assert.match(warning,/txt/);
  done(sample);
  await pending;
  assert.equal(out.textContent,warning);
  reset();
  assert.equal(out.textContent,'');
  assert.equal(file.value,'');
  assert.equal(controls['school-tools'].open,false);
});
