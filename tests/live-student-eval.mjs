import {readFileSync} from 'node:fs';
import {searchBoards,recommend,researchPanel} from '../dist/career-research.mjs';
import {matchingFields,customerProfile} from '../dist/account/profile.mjs';
import {compareRole} from '../dist/career-coach.mjs';
import {openCoach} from '../dist/coach-view.mjs';
import {escapeHtml} from '../dist/core.mjs';
const model=JSON.parse(readFileSync(new URL('../dist/career-model.json',import.meta.url)));
const tracks=[
['Data & analytics','Data Scientist','Business Analyst','SQL, Python, Statistics, Tableau','Analyze customer data and build models'],
['Finance & business','Financial Analyst','Investment Analyst','Excel, Financial modeling, Forecasting','Forecast revenue and prepare financial models'],
['Marketing & growth','Product Marketing','Growth Analyst','Campaigns, Google Analytics, Customer insights','Measure marketing campaigns'],
['Software & technology','Backend Engineer','Frontend Engineer','Python, JavaScript, Java, AWS','Build web applications and APIs'],
['Design & user experience','Product Designer','UX Researcher','Figma, User research, Design','Prototype interfaces for mobile applications'],
['Operations & supply chain','Supply Chain Analyst','Production Planner','Inventory management, Excel, Supply chain','Manage inventory and logistics'],
['Accounting & audit','Staff Accountant','Internal Auditor','Accounting, Excel, Auditing','Reconcile accounts and prepare financial statements'],
['Cybersecurity','Security Engineer','Security Analyst','Python, Cybersecurity, Incident response','Protect cloud infrastructure and investigate incidents'],
['Engineering & manufacturing','Electrical Engineer','Mechanical Engineer','AutoCAD, MATLAB, CAD','Design and test hardware for vehicles'],
['Product management','Associate Product Manager','Product Analyst','SQL, Product management, Customer insights','Plan product launches and measure adoption']];
const people=tracks.flatMap(([career_focus,t,u,skills,career_goal],k)=>Array.from({length:4},(_,i)=>{
const n=k*4+i+1;
const f=matchingFields({career_focus,skills,target_roles:[t,u,t+' Intern',''][i],preferred_location:'other',custom_location:['Los Angeles, CA','Seattle, WA','San Francisco, CA','New York, NY'][(i+k)%4],opportunity_type:['Entry level','Full-time','Internship','New graduate'][i],work_mode:['Hybrid','Remote','On-site',''][i],graduation_month:['2027-06','2026-12','2028-05','2027-05'][i],experience:i===1?'':'Used '+skills.split(', ')[i%3]+' in a class project to reduce errors by '+(n+5)+'%.'});
return customerProfile('r3-'+n,{...f,career_goal,display_name:'Test '+n})}));

// Opt-in only. Share public responses across profiles; never supply student data.
if(process.argv[2]!=='--live')throw Error('Run explicitly: node tests/live-student-eval.mjs --live');
const get=globalThis.fetch;
const cache=new Map();
async function read(url,options){
  if(!cache.has(url)){
    const response=await get(url,options);
    cache.set(url,{ok:response.ok,data:response.ok?await response.json():null});
  }
  const {ok,data}=cache.get(url);
  return {ok,json:async()=>data};
}
globalThis.fetch=async url=>{
  if(url!=='/career-model.json')throw Error('Unexpected coach request');
  return {ok:true,json:async()=>model};
};
const output=[];
try{
  for(const p of people){
    const ix=await searchBoards(model,p,read);
    const cards=researchPanel(ix,p,Date.now(),true);
    const matches=[];
    for(const {job,cautions,reasons} of recommend(ix,p).slice(0,5)){
      const prep=compareRole(model,p,job.title+' '+job.excerpt,'',job.title,job.company);
      const form={elements:{resume:{value:''}}},results={};
      const root={isConnected:true,querySelector:s=>s==='form'?form:results};
      await openCoach('role',{profile:p,job},()=>{},{open:true,querySelector:()=>root});
      const rendered=root.innerHTML.includes(escapeHtml(job.title)) &&
        root.innerHTML.includes('href="'+escapeHtml(job.url)+'"') &&
        results.innerHTML.includes('<h3>Practice question</h3><p>'+escapeHtml(prep.question)+'</p>') &&
        cards.includes('data-tool="role" data-id="'+job.id+'"');
      if(!rendered)process.exitCode=1;
      matches.push({id:job.id,title:job.title,url:job.url,location:job.location,rendered,...prep,cautions,reasons});
    }
    output.push({profile:p,matches,unconfirmed:ix.unconfirmed,sources:ix.sources});
  }
  console.log(JSON.stringify(output,null,2));
}finally{globalThis.fetch=get;}
