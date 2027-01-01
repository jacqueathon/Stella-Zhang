import test from 'node:test';
import assert from 'node:assert/strict';
import {sectionsForReview, reviewOptions, draftEdits, resumeSkills} from '../dist/account/resume-review.mjs';
import {readResumeFile, resumeDocx} from '../dist/company-docx.mjs';
import {parseResume} from '../dist/company-package.mjs';
import {matchingFields, customerProfile} from '../dist/account/profile.mjs';
import {readResumePdf} from '../dist/account/resume-file.mjs';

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

const pdf={size:12,arrayBuffer:async()=>new TextEncoder().encode('%PDF-1.7\n')};
const run=(str,x,y,width)=>({str,transform:[1,0,0,1,x,y],height:10,width});
test('local PDF text preserves columns and feeds the same review without saving contact details',async()=>{
  const items=[run('EDUCATION',10,100,50),run('UC',10,80,15),run('Irvine',29,80,28),run('2027',190,80,20),
    run('MBA',10,65,20),run('PROJECTS',10,50,60),run('Demand forecast',10,35,85),run('a@example.test',10,20,70)];
  let cleaned=0, destroyed=0;
  const value=await readResumePdf(pdf,async()=>({
    promise:Promise.resolve({numPages:1,getPage:async()=>({getTextContent:async()=>({items}),cleanup(){cleaned++}})}),
    destroy(){destroyed++}
  }));
  assert.match(value,/UC Irvine\t2027/);
  assert.deepEqual(await options(value),{university:['University of California, Irvine'],degree:['MBA'],experience:['Demand forecast']});
  assert.deepEqual([cleaned,destroyed],[1,1]);
});

test('oversize, invalid, scanned and unreadable PDFs fail locally and release readers',async()=>{
  const never=()=>assert.fail('Invalid file reached PDF.js');
  await assert.rejects(readResumePdf({size:5*1024*1024+1,arrayBuffer:never},never),/5 MB/);
  await assert.rejects(readResumePdf({size:0,arrayBuffer:async()=>new ArrayBuffer(0)},never),/Invalid PDF/);
  for(const [numPages,items,error] of [[13,[],/12 pages/],[1,[],/selectable/],[1,null,/unreadable/],
      [1,[{str:'a'.repeat(100001)}],/Too much/]]){
    let destroyed=false,cleaned=false;
    const page={getTextContent:async()=>{if(!items)throw Error('unreadable');return {items}},cleanup(){cleaned=true}};
    const load=()=>({promise:Promise.resolve({numPages,getPage:async()=>page}),destroy(){destroyed=true}});
    await assert.rejects(readResumePdf(pdf,load),error);
    assert.equal(destroyed,true);
    assert.equal(cleaned,numPages===1);
  }
});

test('the optional shortcut opens the picker and a replacement file discards pending suggestions',async()=>{
  const {installSchoolPicker}=await import('../dist/account/schools.mjs');
  const file={focus(){this.focused=true}}, out={textContent:'', replaceChildren(){this.textContent=''}};
  const result={setAttribute(){}};
  const tools={querySelector:()=>({}),after:p=>assert.equal(p,result)};
  const controls={'school-file':file,'school-options':out,'school-tools':tools,'school-source':{},'profile-options':{},'resume-start':{}};
  const reset=installSchoolPicker({querySelector:s=>controls[s.slice(1)],ownerDocument:{createElement:()=>result}},
    {approve:async current=>current()});
  controls['resume-start'].onclick();
  assert.equal(controls['profile-options'].open,true);
  assert.equal(tools.open,true);
  assert.equal(file.focused,true);
  file.files=[{name:'bad.PDF',size:0,arrayBuffer:async()=>new ArrayBuffer(0)}];
  await file.onchange();
  assert.match(out.textContent,/add your résumé later/);
  assert.equal(file.value,'');
  let done;
  file.files=[{name:'old.txt',size:10,text:()=>new Promise(resolve=>{done=resolve})}];
  const pending=file.onchange();
  await Promise.resolve();
  file.files=[{name:'other.bin',size:12}];
  await file.onchange();
  const warning=result.textContent;
  assert.match(warning,/txt/);
  done(sample);
  await pending;
  assert.equal(result.textContent,warning);
  assert.doesNotMatch(out.textContent,/University of California/);
  reset();
  assert.equal(out.textContent,'');
  assert.equal(file.value,'');
  assert.equal(controls['school-tools'].open,false);
});

test('résumé skills use recognised examples, skip contact and denied lines and omit existing skills',()=>{
  const source = [
    'alice@tableau.example | AWS', 'Education', 'Data Analysis', 'Work experience',
    'Marketing Communications Executive | Bank | Jan 2022 - Present',
    '• Used Google Analytics for SEO and social media campaigns.',
    '• Did not use Salesforce or Figma.', '• Built weekly reports with Python.',
    'Skills: SQL, Excel, Power BI, MadeUpSkill', 'No Java experience', 'Never used React',
    'Tableau@example.test','www.example.org/JavaScript', 'References','Java'
  ].join('\n');
  assert.deepEqual(new Set(resumeSkills(source,['excel'])),
    new Set(['Google Analytics','SEO','Social media','Campaigns','Python','SQL','Power BI']));
  assert.deepEqual(resumeSkills('Skills\nI have no experience with SQL. I want to learn Excel.'),[]);
  assert.deepEqual(resumeSkills('Technical skills: Tableau'),['Tableau']);
  assert.deepEqual(resumeSkills('Work experience\n• Used Excel, not Tableau. Would like to learn Python.'),['Excel']);
  assert.deepEqual(resumeSkills('Skills: Excel, excel',['EXCEL']),[]);
});

test('only selected skills and edited work details enter the existing profile fields',()=>{
  const fields=basic(), before=structuredClone(fields);
  const items=[choice('experience','Marketing Communications Executive'),choice('skills','SEO'),
    choice('skills','Excel'),choice('skills','SEO'),choice('skills','Not offered')];
  const edits=draftEdits(fields,items,['SEO','Excel','Power BI']);
  assert.deepEqual(fields,before);
  assert.deepEqual(edits,{experience:'Work already entered\nMarketing Communications Executive',skills:'Excel, SEO'});
  const profile=customerProfile('a',matchingFields({career_focus:'Marketing & growth',...edits}));
  assert.deepEqual(profile.skills,['Excel','SEO']);
  assert.equal(profile.experience,edits.experience);
  assert.equal(profile.resume,'');
  fields.skills.disabled=true;
  assert.deepEqual(draftEdits(fields,[choice('skills','SEO')],['SEO']),{});
});

test('a full skill list or edited contact detail prevents partial additions',()=>{
  const fields=basic();
  fields.skills.value=Array.from({length:20},(_,i)=>'Skill '+i).join(', ');
  const before=structuredClone(fields);
  assert.throws(()=>draftEdits(fields,[choice('experience','Analyst'),choice('skills','SQL')],['SQL']),/20 skills/);
  assert.deepEqual(fields,before);
  for (const contact of ['Analyst me@example.test','Analyst 949-555-0123','View https://example.test']) {
    assert.throws(()=>draftEdits(fields,[choice('experience',contact)]),/contact/);
  }
  const short=basic();
  short.skills.maxLength=8;
  assert.throws(()=>draftEdits(short,[choice('skills','SQL')],['SQL']),/full/);
});
