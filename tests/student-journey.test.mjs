import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchingFields,customerProfile} from '../dist/account/profile.mjs';
import {searchBoards,recommend,researchPanel} from '../dist/career-research.mjs';
import {compareRole,skillSuggestions} from '../dist/career-coach.mjs';
import {openCoach} from '../dist/coach-view.mjs';

const model=JSON.parse(readFileSync(new URL('../dist/career-model.json',import.meta.url)));
const cases=[
  ['Data Analyst','Data & analytics','SQL, Tableau','Build SQL dashboards in Tableau.','Built SQL dashboards for a student club.'],
  ['Financial Analyst','Finance & business','Excel, Forecasting','Use Excel for forecasting.','Used Excel to model revenue and costs.'],
  ['Marketing Coordinator','Marketing & growth','Google Analytics, Campaigns','Measure campaigns using Google Analytics.','Measured campaigns with Google Analytics.'],
  ['Software Engineer','Software & technology','Python, AWS','Build Python services deployed on AWS.','Built Python services on AWS.'],
  ['UX Designer','Design & user experience','Figma, User research','Conduct user research and prototype in Figma.','Tested Figma prototypes with volunteers.'],
  ['Supply Chain Coordinator','Operations & supply chain','Logistics, Excel','Improve inventory management and logistics.','Planned logistics for a campus event.']
];
const boards=['figma','reddit','discord','rocketlab','robinhood','thetradedesk'];
function student(i,changes={}){
  const [title,career_focus,skills,,experience]=cases[i];
  const fields=matchingFields({career_focus,skills,experience,target_roles:title,graduation_month:'2027-06',...changes});
  return customerProfile('fixture-'+i,{display_name:'Student '+i,career_goal:'Find an entry level role',...fields});
}
function row(i,title,content,place='Irvine, CA',board='figma'){
  return {board,id:i,title,content,location:{name:place},absolute_url:'https://job-boards.greenhouse.io/'+board+'/jobs/'+i};
}
const vacancies=cases.map(([title,,,body],i)=>row(i+1,title,body,'Irvine, CA',boards[i]));
async function search(profile,rows=vacancies){
  const reads=[];
  const index=await searchBoards(model,profile,async url=>{
    const [,, ,board,,id]=new URL(url).pathname.split('/');
    const list=rows.filter(r=>r.board===board);
    if(id)reads.push(board+':'+id);
    return {ok:true,json:async()=>id?list.find(r=>String(r.id)===id):{jobs:list.map(({content,...r})=>r)}};
  });
  return {index,reads,ranked:recommend(index,profile)};
}

for(const [i,[title,,,body,example]] of cases.entries()){
  test('Saved preferences → My matches → interview: '+title,async()=>{
    const profile=student(i);
    const {ranked,index}=await search(profile);
    assert.equal(ranked[0]?.job.title,title);
    const job=ranked[0].job;
    assert.equal(job.url,vacancies[i].absolute_url);
    const panel=researchPanel(index,profile,Date.now(),true);
    assert.ok(panel.includes('data-tool="role" data-id="'+job.id+'"'));
    assert.equal(job.excerpt,body.toLowerCase());
    const prep=compareRole(model,profile,job.title+' '+job.excerpt,'',job.title);
    assert.ok(prep.question.includes(title));
    assert.ok(profile.skills.some(skill=>prep.question.includes(skill)),prep.question);
    assert.ok(prep.proof.includes(example));
    assert.ok(prep.known.some(term=>profile.skills.includes(term)));
    assert.ok(!prep.proof.some(x=>x!==example));
  });
}

const goals=[
  ['Build dashboards and query databases','SQL, Tableau'],
  ['Forecast revenues and evaluate budgets','Excel, Financial modeling'],
  ['Measure campaign results and audience engagement','Google Analytics'],
  ['Build web applications','JavaScript, Python'],
  ['Prototype interfaces and test them','Figma'],
  ['Coordinate shipments and inventory','Logistics']
];
for(const [i,[goal,skills]] of goals.entries()){
  test('No target title: '+goal,async()=>{
    const profile={...student(i,{target_roles:'',experience:'',skills}),goal};
    const {ranked}=await search(profile);
    assert.equal(ranked[0]?.job.title,cases[i][0]);
  });
}

test('Changing only the target role changes first place, with the same skills and goal',async()=>{
  const profile=student(0,{skills:'Excel, SQL',career_focus:'Career exploration',experience:''});
  for(const roles of ['Data Analyst','Financial Analyst','Data Analyst']){
    assert.equal((await search({...profile,roles})).ranked[0].job.title,roles);
  }
});

test('City and state are one preference, not an entire state; multiple cities still work',async()=>{
  const rows=[row(1,'Data Analyst','SQL','San Francisco, CA'),row(2,'Data Analyst','SQL','Irvine, CA','reddit')];
  const profile=student(0,{preferred_location:'other',custom_location:'Irvine, CA'});
  const {ranked}=await search(profile,rows);
  assert.equal(ranked[0].job.location,'Irvine, CA');
  assert.ok(ranked[1].cautions.includes('Preferred location not confirmed.'));
  const spelledOut=await search({...profile,location:'Irvine, California'},rows);
  assert.equal(spelledOut.ranked[0].job.location,'Irvine, CA');
  assert.ok(spelledOut.ranked[1].cautions.includes('Preferred location not confirmed.'));
  for(const place of ['Irvine','Irvine, California','Irvine, CA (Hybrid)']){
    const {ranked:[match]}=await search(profile,[row(3,'Data Analyst','SQL',place)]);
    assert.ok(match.reasons.includes('Preferred area listed'),place);
  }
  const portland={...profile,location:'Portland, OR'};
  for(const [place,expected] of [['Portland, Oregon',true],['Portland, ME',false]]){
    const {ranked:[match]}=await search(portland,[row(4,'Data Analyst','SQL',place)]);
    assert.equal(match.reasons.includes('Preferred area listed'),expected,place);
  }
  for(const place of ['Seattle, San Francisco','San Francisco, CA, Seattle, WA','CA']){
    assert.ok((await search({...profile,location:place},rows)).ranked.find(r=>r.job.id==='figma:1').reasons.includes('Preferred area listed'));
  }
});

test('A denied work mode cannot earn a preference bonus',async()=>{
  for(const [mode,description] of [['Hybrid','This position is not hybrid. Work on-site.'],['Hybrid','Hybrid work is not available.'],['Remote','This is not a fully remote position.'],['On-site','No on-site work. This is a fully remote role.']]){
    const {ranked}=await search(student(0,{work_mode:mode}),[row(1,'Data Analyst',description)]);
    assert.ok(!ranked[0].job.signals.includes(mode),description);
    assert.ok(ranked[0].cautions.some(c=>c.includes('work is available')));
  }
});

test('Two requisitions with one title: check both, present the better confirmed match once',async()=>{
  const rows=[row(1,'Data Analyst','On-site work. SQL.'),row(2,'Data Analyst','Hybrid work. SQL.')];
  for(const [work_mode,id] of [['Hybrid',2],['On-site',1]]){
    const {ranked,reads}=await search(student(0,{work_mode}),[...rows,rows[0]]);
    assert.deepEqual(reads.sort(),['figma:1','figma:2']);
    assert.equal(ranked.length,1);
    assert.equal(ranked[0].job.id,'figma:'+id);
  }
});

test('Repeated titles never crowd out distinct roles or exceed the request budget',async()=>{
  const rows=boards.flatMap((board,i)=>Array.from({length:8},(_,j)=>row(10*i+j+1,'Data Analyst','SQL','Irvine',board)));
  rows.push(row(99,'Junior Data Analyst','SQL','Portland','reddit'));
  const {reads}=await search(student(0),rows);
  assert.ok(reads.includes('reddit:99'));
  assert.equal(reads.length,15);
  assert.equal(new Set(reads).size,15);
  for(const board of boards)assert.ok(reads.filter(r=>r.startsWith(board+':')).length<=5);
});

test('Explicit lack of experience is not an interview example or a shared skill',()=>{
  const p={skills:['Excel'],experience:'No experience with SQL. I have never used Tableau. Built reports in Excel.'};
  const result=compareRole(model,p,'Use Excel, SQL, Python and Tableau.','I have not used Python.');
  assert.deepEqual(result.known,['Excel']);
  assert.deepEqual(result.proof,['Built reports in Excel.']);
  for(const skill of ['SQL','Python','Tableau'])assert.ok(result.gaps.includes(skill));
  const mixed=compareRole(model,{skills:[]},'SQL and Python','Built a SQL report, but have no experience with Python.');
  assert.deepEqual(mixed.known,['SQL']);
  assert.deepEqual(mixed.proof,['Built a SQL report']);
});

test('Skill suggestions and interview evidence both exclude common denials',()=>{
  for(const text of ["I haven't used SQL.","I don’t know SQL.","No SQL experience.","I have zero experience with SQL."]){
    const p={skills:[],experience:text};
    assert.deepEqual(skillSuggestions(model,p,text),[],text);
    const prep=compareRole(model,p,'SQL');
    assert.deepEqual(prep.known,[],text);
    assert.deepEqual(prep.proof,[],text);
    assert.match(prep.question,/get up to speed/);
  }
  const mixed='Built SQL reports without Python.';
  assert.deepEqual(skillSuggestions(model,{},mixed),['SQL']);
  assert.deepEqual(compareRole(model,{},'SQL and Python',mixed).known,['SQL']);
  assert.deepEqual(skillSuggestions(model,{},'SQL'),['SQL']);
  const independent='Without assistance, I built a SQL dashboard.';
  assert.deepEqual(compareRole(model,{},'SQL',independent).proof,[independent]);
  assert.deepEqual(skillSuggestions(model,{},independent),['SQL']);
});

test('The verb excel is not spreadsheet evidence',async()=>{
  const p=student(1);
  const job=row(23,'Financial Analyst','You will excel at forecasting.');
  const {ranked}=await search(p,[job]);
  assert.ok(!ranked[0].job.skills.includes('excel'));
  assert.ok(!compareRole(model,p,job.content).known.includes('Excel'));
});

test('The actual coach renders the selected vacancy, question, source and matching example',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,'/career-model.json');
    return {ok:true,json:async()=>model};
  });
  const profile=student(0);
  const {ranked}=await search(profile);
  const live=ranked[0].job;
  const collected={title:'Reporting Analyst',company:'Fixture',url:'https://jobs.lever.co/fixture/123',
    collected:true,observedLabel:'Today',excerpt:'Develop SQL reports.'};
  for(const job of [live,collected]){
    const form={elements:{resume:{value:''}}},results={};
    const root={isConnected:true,querySelector:s=>s==='form'?form:results};
    await openCoach('role',{profile,job},()=>{},{open:true,querySelector:()=>root});
    assert.ok(root.innerHTML.includes(job.title)&&root.innerHTML.includes(job.url));
    const question=results.innerHTML.split('<h3>Practice question</h3><p>')[1].split('</p>')[0];
    assert.ok(question.includes(job.title),question);
    assert.match(question,/SQL/);
    assert.ok(results.innerHTML.includes(profile.experience));
  }
});
