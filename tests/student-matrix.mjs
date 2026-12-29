// Offline pilot evaluation. Labels and task skills are fixture metadata only.
import {readFileSync} from 'node:fs';
import {mock} from 'node:test';
import {escapeHtml} from '../dist/core.mjs';
import {openCoach} from '../dist/coach-view.mjs';
import {matchingFields,customerProfile} from '../dist/account/profile.mjs';
import {searchBoards,recommend,researchPanel} from '../dist/career-research.mjs';
import {compareRole} from '../dist/career-coach.mjs';

const model=JSON.parse(readFileSync(new URL('../dist/career-model.json',import.meta.url)));
const tracks=[
  ['Data & analytics','Analyze product usage and build dashboards','SQL|Tableau|Python|Statistics',
    'Data Analyst|Business Intelligence Analyst|Product Data Analyst|Analytics Associate|Reporting Analyst|Data Analytics Intern|Junior Data Analyst|Senior Data Analyst'],
  ['Finance & business','Forecast revenue and evaluate budgets','Excel|Forecasting|Financial modeling|Budgeting',
    'Financial Analyst|FP&A Analyst|Finance Associate|Financial Planning Analyst|Corporate Finance Analyst|Finance Intern|Junior Financial Analyst|Senior Financial Analyst'],
  ['Marketing & growth','Measure marketing performance and grow audiences','Google Analytics|Campaigns|Customer insights|Marketing',
    'Marketing Coordinator|Growth Marketing Analyst|Digital Marketing Specialist|Campaign Coordinator|Marketing Associate|Marketing Intern|Junior Marketing Analyst|Senior Marketing Manager'],
  ['Software & technology','Develop software and build web applications','JavaScript|Python|AWS|Java',
    'Software Engineer|Backend Developer|Full Stack Engineer|Software Developer|Frontend Engineer|Software Engineering Intern|Junior Software Engineer|Senior Software Engineer'],
  ['Design & user experience','Prototype interfaces and study how people use them','Figma|Prototyping|User research|User experience',
    'UX Designer|Product Designer|UX Researcher|Interaction Designer|User Experience Designer|UX Design Intern|Junior UX Designer|Senior Product Designer'],
  ['Operations & supply chain','Plan inventory and improve supply chain operations','Logistics|Inventory management|Supply chain|Excel',
    'Supply Chain Analyst|Logistics Coordinator|Inventory Analyst|Supply Planner|Supply Chain Coordinator|Logistics Intern|Junior Supply Chain Analyst|Senior Supply Chain Analyst'],
  ['Accounting & audit','Reconcile accounts and audit financial records','Accounting|Reconciliation|Auditing|Excel',
    'Accountant|Audit Associate|Accounting Analyst|Tax Accountant|Accounts Payable Specialist|Accounting Intern|Junior Accountant|Senior Accountant'],
  ['Cybersecurity','Investigate threats and protect information systems','Cybersecurity|Incident response|Risk assessment|Networking',
    'Security Analyst|Cybersecurity Analyst|Information Security Analyst|Security Operations Analyst|Cyber Risk Analyst|Cybersecurity Intern|Junior Security Analyst|Senior Security Analyst']
].map(([focus,goal,skills,titles])=>({focus,goal,skills:skills.split('|'),titles:titles.split('|')}));
const cities=['Irvine, CA','Seattle, WA','Los Angeles, CA','San Diego, CA','Portland, OR'];
const modes=['Hybrid','Remote','On-site'];
const tracksById=new Map();
const boards=Object.keys(model.boards).filter(b=>!['sofi','airbnb'].includes(b));
const rows=tracks.flatMap(({titles,skills},track)=>titles.map((title,i)=>{
  const id=100+track*10+i,board=boards[(i+track)%boards.length];
  const tools=[skills[i%4],skills[(i+1)%4]];
  const mode=modes[(track+i)%3],city=cities[(2*track+i)%cities.length];
  tracksById.set(board+':'+id,{track,tools,senior:i===7});
  return {board,id,title,location:{name:city},absolute_url:'https://job-boards.greenhouse.io/'+board+'/jobs/'+id,
    content:'<p>'+ (i===5?'Summer internship':'Full-time')+'. '+(mode==='Remote'?'Fully remote':mode)+'. Use '+tools.join(' and ')+' to deliver weekly projects. Strong communication required.</p>'};
}));
const profiles=tracks.flatMap(({focus,goal,skills,titles},track)=>Array.from({length:5},(_,i)=>{
  const id=track*5+i+1;
  const project='Applied '+skills[i%3]+' to a campus project and reduced errors by '+(id+2)+'%.';
  const fields=matchingFields({career_focus:focus,skills:[skills[i%3],skills[(i+1)%3],i===4?'Communication':skills[3]].join(', '),
    target_roles:[titles[0],titles[1],titles[5],'',titles[0]+', '+titles[2]][i],
    experience:[project,'',project,'',project+' I have never used '+skills[(i+2)%3]+'.'][i],
    preferred_location:'other',custom_location:cities[(track+i)%5],work_mode:modes[(track+i)%3],
    opportunity_type:['Entry level','Full-time','Internship','New graduate','Full-time'][i],
    graduation_month:['2027-06','2026-12','2028-05','2027-05','2027-12'][i]});
  return {track,project,profile:customerProfile('sample-'+id,{...fields,display_name:'Student '+id,career_goal:goal})};
}));

async function rendersComparison(profile,job,prep){
  const form={elements:{resume:{value:''}}},results={};
  const root={isConnected:true,querySelector:s=>s==='form'?form:results};
  await openCoach('role',{profile,job},()=>{},{open:true,querySelector:()=>root});
  return root.innerHTML.includes('<h3>'+escapeHtml(job.title)+' ') &&
    root.innerHTML.includes('href="'+job.url+'"') &&
    results.innerHTML.includes('<h3>Practice question</h3><p>'+escapeHtml(prep.question)+'</p>') &&
    prep.proof.every(s=>results.innerHTML.includes(escapeHtml(s)));
}

export async function evaluateStudents(){
  const request=mock.method(globalThis,'fetch',async url=>{
    if(url!=='/career-model.json')throw Error('Unexpected request: '+url);
    return {ok:true,json:async()=>model};
  });
  try{return await evaluateBoards();}
  finally{request.mock.restore();}
}

async function evaluateBoards(){
  const output=[];
  for(const {track,project,profile} of profiles){
    const index=await searchBoards(model,profile,async url=>{
      const [, , ,board,,id]=new URL(url).pathname.split('/');
      const page=rows.filter(r=>r.board===board);
      return {ok:true,json:async()=>id?page.find(r=>r.id===Number(id)):{jobs:page.map(({content,...row})=>row)}};
    });
    const html=researchPanel(index,profile,Date.now(),true);
    const matches=[];
    for(const {job,cautions,reasons} of recommend(index,profile).slice(0,5)){
      const label=tracksById.get(job.id);
      const prep=compareRole(model,profile,job.title+' '+job.excerpt,'',job.title);
      const question=prep.question.replace(job.title,'').toLowerCase();
      const supported=label.tools.filter(s=>profile.skills.includes(s));
      matches.push({rank:matches.length+1,id:job.id,title:job.title,company:job.company,source:job.url,field:label.track===track,
        reasons,cautions,tools:label.tools,rendered:await rendersComparison(profile,job,prep),
        senior:label.senior,seniorityWarning:cautions.some(s=>s.includes('seniority')),
        action:html.includes('data-tool="role" data-id="'+job.id+'"'),
        named:prep.question.includes(job.title),taskSkill:label.tools.some(s=>new RegExp('\\b'+s+'\\b','i').test(question)),
        supportedSkills:supported.every(s=>prep.known.includes(s)),
        evidence:prep.proof.every(line=>profile.experience.includes(line)&&line===project),
        ...prep});
    }
    output.push({profile,matches});
  }
  return output;
}

if(import.meta.main) console.log(JSON.stringify(await evaluateStudents(),null,2));
