import {escapeHtml as esc} from './core.mjs';
import {normCompany} from './social-capital.mjs';
import {mentionsSchool} from './account/schools.mjs';
import {classifyTitle} from './discovery-functions.mjs';

const direct = /^https:\/\/(?:www\.)?linkedin\.com\/in\/[\w%-]{1,130}\/?$/i;
const stop = new Set('senior junior manager specialist lead entry associate director team staff principal level'.split(' '));
const terms = t=>String(t||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2&&!stop.has(w));
const roles=['Recent graduate','Person in the role','School connection','Recruiter','Manager at the employer','Senior leader'];
const dateStamp = day=>/^\d{4}-\d{2}-\d{2}$/.test(day||'') ? day : 'date unknown';

// Use a school record, never an employer name, to identify a school connection.
// A manager title alone cannot identify the hiring manager for this vacancy.
export function conversationOptions(job,profile,people){
  const employer=normCompany(job.company);
  if(!employer||!job.title)return [];
  const target=classifyTitle(job.title).functions;
  const words=terms(job.title),seen=new Set(),results=[];
  for(const person of people){
    if(!person?.name||normCompany(person.company)!==employer)continue;
    const title=person.title||'Role unconfirmed';
    const {functions,level}=classifyTitle(title);
    const common=functions.filter(f=>target.includes(f));
    const specific=terms(title).filter(w=>words.includes(w));
    const school=profile.university&&[person.school,...(person.education?.schools||[])].find(s=>typeof s==='string'&&mentionsSchool(s,profile.university));
    const leader=level==='Leaders'||/\b(head|vp|chief|president|director|ceo|cto|cfo|founder)\b/i.test(title);
    const recruitment=/recruit|talent acquisition|campus hiring/i.test(title);
    const manager=level==='Managers'||/\b(manager|lead)\b/i.test(title);
    const graduate=/\b(new grad(?:uate)?|recent graduate|graduate trainee|graduate analyst)\b/i.test(title);
    // A source must actually state a graduate role. Never infer age or graduation.
    const relevant=common.length||specific.length;
    const exact=title.trim().toLowerCase()===job.title.trim().toLowerCase();
    const rank=leader?5:recruitment?3:graduate&&relevant?0:exact?1:manager?4:school&&relevant?2:relevant?1:school?2:6;
    const topic=common[0]?.toLowerCase()||'your work';
    const question=[
      'Which project helped you get your first opportunity at '+job.company+'?',
      'Which parts of '+topic+' take the most time in a typical week at '+job.company+'?',
      'Who would you suggest I speak to about the '+job.title+' role at '+job.company+'?',
      'For the '+job.title+' opening, which requirements do you expect a candidate to demonstrate on day one?',
      'What would someone in the '+job.title+' role be expected to own in the first three months?',
      'Which changes at '+job.company+' are most likely to shape the work of this team?',
      'Do you know which team at '+job.company+' works most closely with the '+job.title+' role?'
    ][rank];
    const label=rank===2&&common.length?'School connection in a related field':rank===1&&!exact?'Related role':roles[rank]||'Employer contact';
    const url=person.linkedin?.url||person.url||'';
    const why=[school&&'School in common · '+school,person.imported&&'In your LinkedIn export',person.own&&'In your contacts',
      common.length&&'Shared field · '+common.join(', '),specific.length&&!common.length&&'Shared role term · '+specific[0]].filter(Boolean);
    const key=person.name.trim().toLowerCase()+'|'+title.toLowerCase();
    if(seen.has(key))continue;
    seen.add(key);
    results.push({person,rank,label,question,why:why.join(' · ')||'Listed at the same employer. No other overlap confirmed.',
      direct:direct.test(url)?url:'',order:rank*100-(person.imported?30:0)-(school?20:0)-(common.length?10:0)-(specific.length?4:0)-(direct.test(url)?2:0)});
  }
  return results.sort((a,b)=>a.order-b.order||a.person.name.localeCompare(b.person.name));
}
export function conversationStep(job,profile,people){
  const picks=conversationOptions(job,profile,people);
  const company=esc(job.company),title=esc(job.title);
  const key=job.url?'posting:'+job.url:job.id||'';
  const action=(question,name='')=>'<button type="button" class="text-button" data-action="question-task" data-id="'+esc(key)+'" data-title="'+title+'" data-company="'+company+'" data-question="'+esc(question)+'" data-person="'+esc(name)+'">Plan a follow-up</button>';
  const candidates=picks.slice(0,3).map(({person,label,why,question,direct})=>{
    const search='https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords:person.name+' '+job.company});
    const info=person.imported?'Imported connection':person.own?'Personal contact':'Source checked · '+dateStamp(person.lastChecked);
    return '<article><small>'+esc(label)+' · '+esc(info)+'</small><strong>'+esc(person.name)+' · '+esc(person.title||'Role unconfirmed')+'</strong>'+
      '<p>'+esc(why)+'</p><p>“'+esc(question)+'”</p><div class="sj-actions">'+
      '<a class="text-button" href="'+esc(direct||search)+'" rel="noopener noreferrer" target="_blank">'+(direct?'LinkedIn profile':'Search LinkedIn')+' ↗</a>'+
      (person.id?'<button type="button" class="text-button" data-action="person" data-id="'+esc(person.id)+'">Plan a conversation</button>':'')+
      action(question,person.imported?'':person.name)+'</div></article>';
  });
  const question='For the '+job.title+' role at '+job.company+', which project best shows what your team works on?';
  return '<section class="sj-people"><h3>Who could I speak to?</h3>'+
    (candidates.length?candidates[0]+(candidates.length>1?'<details><summary>Other people to consider</summary>'+candidates.slice(1).join('')+'</details>':'')+
    '<small>Check their current role before reaching out. Involvement in this vacancy is unconfirmed.</small>':
    '<p>No contact confirmed here yet. Start with a graduate or someone in a similar role at '+company+'.</p><p>“'+esc(question)+'”</p><div class="sj-actions">'+
    '<a class="text-button" href="https://www.linkedin.com/search/results/people/?'+esc(String(new URLSearchParams({keywords:job.company+' '+job.title})))+'" target="_blank" rel="noopener noreferrer">Search LinkedIn ↗</a>'+action(question)+'</div>')+
    '<button type="button" class="text-button" data-action="radar-people" data-company="'+company+'">Browse contacts at '+company+'</button></section>';
}
