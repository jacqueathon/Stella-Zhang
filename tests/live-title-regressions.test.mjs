import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recommend,searchBoards} from '../dist/career-research.mjs';
import {compareRole,skillPatterns} from '../dist/career-coach.mjs';

const model={terms:{},boards:{figma:'Figma'},skills:['figma','sql']};
const list=async (roles,titles,options={})=>{
  const p={roles,location:'Seattle, WA',graduation:'2027-06',opportunity:'Entry level',...options};
  const jobs=titles.map((title,id)=>({id:'figma:'+id,title,location:id?'Portland, OR':'Seattle, WA',
    company:'Fixture '+id,checked:new Date().toISOString(),v:[],skills:[],excerpt:'Full-time.',
    url:'https://job-boards.greenhouse.io/figma/jobs/'+id}));
  return recommend({terms:{},jobs},p);
};

for(const [target,alternative,match] of [
  ['Internal Auditor','AI Engineer, Internal Tools','Internal Audit Manager'],
  ['Electrical Engineer','Junior Manufacturing Engineer','Electrical Engineer II'],
  ['Staff Accountant','Senior Accountant','Accountant'],
  ['Security Engineer','Software Engineer, Cloud Infrastructure','Security Engineer'],
  ['Product Marketing','Staff Product Designer, Merchant Marketing','Product Marketing Specialist']
]){
  test(target+': prefer the occupation to incidental words or career-stage bonuses',async()=>{
    const [first]=await list(target,[alternative,match]);
    assert.equal(first.job.title,match);
  });
}
test('Internships do not outrank graduate options on location; deliberate internship requests remain effective',async()=>{
  const titles=['PhD Intern, Data Science','Data Scientist'];
  for(const opportunity of ['Entry level','New graduate','Internship']){
    const [first]=await list('Data Science',titles,{opportunity,focus:'Data & analytics'});
    assert.equal(first.job.title,titles[opportunity==='Internship'?0:1]);
    if(opportunity==='Internship')assert.match(first.cautions.join(' '),/doctoral/);
  }
});
test('When the available internship is in another field, flag the closer occupational alternative',async()=>{
  const [first]=await list('Associate Product Manager Intern',['Product Design Intern','Associate Product Manager'],
    {focus:'Product management',opportunity:'Internship'});
  assert.equal(first.job.title,'Associate Product Manager');
  assert.ok(first.cautions.includes('Confirm role type: Internship.'));
  assert.ok(!first.reasons.includes('Role wording: Internship'));
});
test('Figma employer text alone is not a skill, a shared pattern or an interview topic',async()=>{
  const p={roles:'Data Analyst',skills:['Figma']};
  const jobs=['Figma is hiring. Join the team at Figma.','Comply with Figma&#39;s candidate privacy policy.','Use Figma for prototyping.']
    .map((content,id)=>({id,title:'Data Analyst '+id,location:{name:'Seattle'},content,
      absolute_url:'https://job-boards.greenhouse.io/figma/jobs/'+id}));
  const index=await searchBoards(model,p,async url=>({ok:true,json:async()=>url.endsWith('/jobs')?{jobs}:jobs[url.split('/').at(-1)]}));
  assert.equal(index.jobs.length,3);
  for(const job of index.jobs){
    const posting=job.title+' '+job.excerpt;
    const prep=compareRole(model,p,posting,'',job.title,job.company);
    const realTool=job.id==='figma:2';
    assert.equal(job.skills.includes('figma'),realTool);
    assert.equal(prep.known.includes('Figma'),realTool);
    assert.equal(/figma/i.test(prep.question),realTool);
    assert.equal(compareRole(model,{},posting,'',job.title,job.company).gaps.some(s=>/^figma$/i.test(s)),realTool);
  }
  assert.deepEqual(skillPatterns(model,p,index.jobs),[]);
  assert.ok(compareRole(model,p,'Figma required.','','','Other').known.includes('Figma'));
});

test('Reporting to leadership is not a leadership requirement for the analyst',async()=>{
  const p={roles:'Analyst',skills:['Leadership','Excel','Testing']};
  const model={terms:{},boards:{figma:'Figma'},skills:['excel','testing','leadership']};
  const jobs=[
    ['Sourcing Analyst','Present recommendations to stakeholders and leadership. Proficiency with Excel.','Excel'],
    ['Controls Analyst','Join a company with an experienced leadership team. Perform control testing.','Testing'],
    ['Planning Analyst','Present results to senior leadership. Demonstrate leadership skills.','Leadership']
  ].map(([title,content,skill],id)=>({id,title,content,skill,location:{name:'Seattle'},
    absolute_url:'https://job-boards.greenhouse.io/figma/jobs/'+id}));
  const index=await searchBoards(model,p,async url=>({ok:true,json:async()=>url.endsWith('/jobs')?{jobs}:jobs[url.split('/').at(-1)]}));
  assert.equal(index.jobs.length,3);
  for(const job of index.jobs){
    const {skill}=jobs.find(j=>j.title===job.title);
    const posting=job.title+' '+job.excerpt;
    const prep=compareRole(model,p,posting,'',job.title,job.company);
    assert.ok(prep.question.includes('use '+skill+' '),prep.question);
    assert.equal(job.skills.includes('leadership'),skill==='Leadership');
    assert.equal(prep.known.includes('Leadership'),skill==='Leadership');
    assert.equal(compareRole(model,{},posting).gaps.some(k=>/^leadership$/i.test(k)),skill==='Leadership');
  }
  assert.ok(!skillPatterns(model,p,index.jobs).some(s=>/^leadership$/i.test(s.skill)));
});
