import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roleContactFit,placeFor} from '../dist/role-contact-fit.mjs';
import {conversationOptions,conversationStep} from '../dist/conversation-step.mjs';
import {contactsFor,networkButton,showNetwork} from '../dist/job-network.mjs';

const job={company:'Example',title:'Marketing Analyst',location:'Los Angeles, California',url:'https://example.org/jobs/1'};
const profile={university:'UC Irvine'};
const education={schools:['University of California, Irvine']};
const fresh={scope:[],executive:false,expires:'2099-01-01T00:00:00Z'};
const contact=(id,title,more={})=>({id,name:'Sample '+id,title,company:'Example Inc.',city:'Los Angeles, CA',
  linkedin:{url:'https://www.linkedin.com/in/example-'+id},directory:true,v45:fresh,...more});
const options=(people,role=job)=>conversationOptions(role,profile,people);
const dialogue=(people,role=job)=>contactsFor(role.company,'Marketing',people,profile.university,6,role);

test('both job surfaces prioritise managers, alumni and peers before recruiting with stable ties',()=>{
  const pool=[contact('r','Technical Recruiter'),contact('x','Chief Marketing Officer'),contact('d','Marketing Associate'),
    contact('b','Historian',{education}),contact('c','Marketing Associate'),contact('a','Marketing Manager')];
  for(const people of [pool,pool.toReversed()]){
    const rows=dialogue(people),picks=options(people);
    assert.deepEqual(rows.map(x=>x.kind),['manager','alumni','peer','peer','recruiter']);
    assert.deepEqual(picks.map(x=>x.person.id),['a','b','c','d','r']);
    assert.deepEqual(rows.map(x=>x.name),picks.map(x=>x.person.name));
    assert.match(picks[0].label,/Possible department manager/);
    assert.match(picks[1].why,/School in common/);
    assert.doesNotMatch(picks[1].why,/Shared field/);
    assert.ok(picks.every(p=>p.question.endsWith('?')));
    assert.ok(rows.every(row=>!Object.hasOwn(row,'v45')));
  }
});

test('exact URL is required for scoped profiles. Unknown scope, expired, unrelated and senior leaders fail closed',()=>{
  const scope=[job.url],targeted=contact('s','Marketing Manager',{v45:{...fresh,scope}});
  for(const role of [{...job,url:''},{...job,url:job.url+'0'},{...job,url:undefined},{...job,url:job.url+'?x=1'}]){
    assert.deepEqual(options([targeted],role),[]);
    assert.deepEqual(dialogue([targeted],role),[]);
  }
  const excluded=[{scope:'*'},{scope:[7]},{scope:null},{executive:true},{executive:undefined},
    {expires:'invalid'},{expires:'2000-01-01T00:00:00Z'}]
    .map((patch,i)=>contact('invalid'+i,'Marketing Director',{v45:{...fresh,...patch}}))
    .concat(contact('vp','VP, Marketing',{education}),contact('sales','Sales Manager'),contact('q','Marketing Manager',{company:'Example Labs'}));
  assert.deepEqual(dialogue(excluded),[]);
  assert.deepEqual(options(excluded),[]);
  assert.equal(roleContactFit(job,targeted,'',Date.parse(fresh.expires)),null);
  assert.equal(roleContactFit(job,targeted,'',NaN),null);
  assert.equal(dialogue([targeted])[0].kind,'manager');
  assert.match(conversationStep(job,profile,[targeted]),/Involvement in this vacancy is unconfirmed/);
  const button=networkButton({...job,location:'" onmouseover="test'});
  assert.ok(button.includes('data-url="'+job.url+'"'));
  assert.doesNotMatch(button,/" onmouseover="/);
  let html;
  const panel={querySelector:()=>({}),querySelectorAll:()=>[]};
  showNetwork({querySelector:()=>panel},(_,body)=>{html=body},
    {employer:job.company,role:job.title,url:job.url,location:job.location},profile,[targeted],null,false,true);
  assert.match(html,/Possible department manager/);
  assert.doesNotMatch(html,/data-lookup|2099|scope|undefined/);
});

test('only a confirmed education record at the selected institution creates a school match',()=>{
  const person=contact('one','Historian',{education});
  for(const school of ['UCI','UC Irvine','University of California, Irvine'])
    assert.equal(roleContactFit(job,person,school).kind,'alumni');
  for(const school of ['UCLA','University of California','Irvine',''])
    assert.equal(roleContactFit(job,person,school),null);
  assert.equal(roleContactFit(job,contact('n','Historian and UCI alumnus',{school:'UCI'}),'UCI'),null);
});

test('seniority and geography can lower a manager to possible peer without overstating the vacancy link',()=>{
  const m=contact('m','Marketing Manager');
  for(const title of ['Marketing Manager','Marketing Director','VP of Marketing']){
    assert.equal(roleContactFit({...job,title},m).kind,'peer');
  }
  assert.equal(roleContactFit(job,{...m,city:'Phoenix'}).kind,'peer');
  assert.equal(roleContactFit(job,{...m,title:'Product Marketing Manager'}).kind,'peer');
  assert.equal(roleContactFit(job,m).kind,'manager');
  for(const [a,b,result] of [
    ['Los Angeles, CA','Los Angeles, California, United States','same'],
    ['Austin, TX','Irvine, CA, Austin, Texas, Denver, CO','same'],
    ['New York, NY','Los Angeles, CA or New York, NY','same'],
    ['Long Beach, CA','Long Beach, NY','other'],['Los Angeles','West Los Angeles, CA','other'],
    ['Irvine','Remote','unknown'],['','Irvine','unknown']
  ])assert.equal(placeFor(a,b),result);
});

test('specialisms distinguish qualifying department roles from incidental overlap',()=>{
  const fit=(title,role)=>roleContactFit({...job,title:role},contact('p',title));
  for(const [title,role] of [['Marketing Manager','Marketing Technology Analyst'],
    ['Manager of Payroll Implementation','Payroll Tax and Compliance Analyst'],
    ['Field Marketing Manager, Pacific Northwest','National Field Marketing Coordinator'],
    ['Senior Software Engineer','QA Analyst'],['Avionics Manager','Mechanical Engineer'],
    ['Fraud Analyst','SVP, Data Science and Analytics'],['Data Analyst','Manager, Payments and Fraud Analytics']])
    assert.equal(fit(title,role),null,role);
  assert.equal(fit('Fraud Analyst','Manager, Payments and Fraud Analytics').kind,'peer');
});

test('a duplicate never replaces a personal record or assigns it the directory metadata',()=>{
  const person=contact('c','Marketing Analyst');
  const mine={name:person.name,company:job.company,title:person.title,own:true,url:person.linkedin.url};
  assert.deepEqual(dialogue([mine,person]),dialogue([mine]));
  assert.deepEqual(options([mine,person]),options([mine]));
  assert.equal(dialogue([mine,person])[0].source,'Your contacts');
  const unlinked={...mine,url:''}, scoped={...person,v45:{...fresh,scope:['https://example.org/jobs/other']}};
  assert.deepEqual(dialogue([unlinked,scoped]),dialogue([unlinked]));
  assert.deepEqual(options([unlinked,scoped]),options([unlinked]));
});
