import {networkEvidence,conversationCue} from './network-evidence.mjs';
import {escapeHtml as esc} from './core.mjs';
import {normCompany,possibleTeamLead} from './social-capital.mjs';
import {mentionsSchool} from './account/schools.mjs';
import {classifyTitle} from './discovery-functions.mjs';
import {roleContactFit} from './role-contact-fit.mjs';

const direct = /^https:\/\/(?:(?:www|[a-z]{2})\.)?linkedin\.com\/in\/((?:[\w-]|%[\da-f]{2}){1,130})\/?$/i;
// Only expose direct LinkedIn person links. Directory source pages and search
// links identify the evidence, not a particular LinkedIn account.
export function contactProfile(person){
  const url=person.linkedin?.url||(person.directory?'':person.url||person.sourceUrl);
  const match=typeof url==='string'&&direct.exec(url);
  if(!match)return '';
  try{return /^[\p{L}\p{M}\p{N}_-]+$/u.test(decodeURIComponent(match[1]))?url:'';}catch{return '';}
}

// Prioritise the first source for the same profile. Different profile URLs
// may belong to namesakes. Never copy a private field into a directory record.
export function uniqueContacts(people){
  const tidy=value=>String(value||'').trim().toLowerCase().replace(/\s+/g,' ');
  const seen=new Set(),identified=new Set(),rows=[];
  for(const person of people){
    if(!tidy(person?.name))continue;
    const company=normCompany(person.company);
    const key=JSON.stringify([company,tidy(person.name),tidy(person.title)]);
    // An unlinked personal contact still takes precedence. Otherwise an
    // out-of-scope directory link could suppress the student's own contact.
    if(person.v45&&seen.has(key))continue;
    const url=contactProfile(person);
    const identity=url?JSON.stringify([company,url.toLowerCase().split('/in/')[1].replace(/\/$/,'')]):key;
    if(url)identified.add(key);
    if(seen.has(identity))continue;
    seen.add(identity);
    rows.push({person,key,url});
  }
  return rows.filter(row=>row.url||!identified.has(row.key)).map(row=>row.person);
}
const stop = new Set('senior junior manager specialist lead entry associate director team staff principal level'.split(' '));
const terms = t=>String(t||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2&&!stop.has(w));
const roles=['Recent graduate','Person in the role','School connection','Recruiter','Possible team lead','Senior leader'];
const dateStamp = day=>/^\d{4}-\d{2}-\d{2}$/.test(day||'') ? day : 'date unknown';

// Use a school record, never an employer name, to identify a school connection.
// A manager title alone cannot identify the hiring manager for this vacancy.
export function conversationOptions(job,profile,people){
  const employer=normCompany(job.company);
  if(!employer||!job.title)return [];
  const evidence=networkEvidence(profile);
  const target=classifyTitle(job.title).functions;
  const words=terms(job.title),results=[];
  for(const person of uniqueContacts(people.filter(p=>normCompany(p?.company)===employer))){
    const reviewed=Object.hasOwn(person,'v45');
    const fit=reviewed?roleContactFit(job,person,profile.university):null;
    if(reviewed&&!fit)continue;
    const title=person.title||'Role unconfirmed';
    const {functions,level}=classifyTitle(title);
    const common=fit?fit.shared:functions.filter(f=>target.includes(f));
    const specific=fit?[]:terms(title).filter(w=>words.includes(w));
    const school=fit?fit.education:profile.university&&[person.school,...(person.education?.schools||[])].find(s=>typeof s==='string'&&mentionsSchool(s,profile.university));
    const leader=level==='Leaders'||/\b(head|vp|chief|president|director|ceo|cto|cfo|founder)\b/i.test(title);
    const recruitment=/recruit|talent acquisition|campus hiring/i.test(title);
    const manager=possibleTeamLead(title);
    const graduate=/\b(new grad(?:uate)?|recent graduate|graduate trainee|graduate analyst)\b/i.test(title);
    // A source must actually state a graduate role. Never infer age or graduation.
    const relevant=common.length||specific.length;
    const exact=title.trim().toLowerCase()===job.title.trim().toLowerCase();
    const rank=fit?{manager:4,alumni:2,peer:1,recruiter:3}[fit.kind]:
      leader?5:recruitment?3:graduate&&relevant?0:exact?1:manager?4:school&&relevant?2:relevant?1:school?2:6;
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
    const label=fit?fit.reason:rank===2&&common.length?'School connection in a related field':rank===1&&!exact?'Related role':roles[rank]||'Employer contact';
    const url=contactProfile(person);
    const why=[school&&'School in common · '+school,person.imported&&'In your LinkedIn export',person.own&&'In your contacts',
      common.length&&'Shared field · '+common.join(', '),specific.length&&!common.length&&'Shared role term · '+specific[0]].filter(Boolean);
    // Preserve the contact type and the existing employer evidence. A
    // person in a different field shouldn't receive a technical job prompt.
    const cue=relevant&&!recruitment&&!leader&&(!fit||fit.kind==='peer')?conversationCue(evidence,person):null;
    if(cue)why.push(cue.reason);
    if(fit?.place==='other')why.push('Different locations · Check the team');
    // Legacy ranks select the question. Reviewed contacts use their separate
    // role-fit ordering, with recruiters after relevant department contacts.
    const order=fit?(fit.kind==='recruiter'?300:100)-fit.score:
      rank*100-(cue?1:0)-(person.imported?30:0)-(school?20:0)-(common.length?10:0)-(specific.length?4:0)-(url?2:0);
    results.push({person,rank,label,question:cue?.question||question,why:why.join(' · ')||'Listed at the same employer. No other overlap confirmed.',
      direct:url,order});
  }
  return results.sort((a,b)=>a.order-b.order||Number(!!a.person.v45)-Number(!!b.person.v45)||
    (a.person.v45&&b.person.v45?a.person.id.localeCompare(b.person.id):a.person.name.localeCompare(b.person.name)));
}
export function conversationStep(job,profile,people){
  const picks=conversationOptions(job,profile,people);
  const company=esc(job.company),title=esc(job.title);
  const key=job.url?'posting:'+job.url:job.id||'';
  const action=(question,name='')=>'<button type="button" class="text-button" data-action="question-task" data-id="'+esc(key)+'" data-title="'+title+'" data-company="'+company+'" data-question="'+esc(question)+'" data-person="'+esc(name)+'">Plan a follow-up</button>';
  const candidates=picks.slice(0,3).map(({person,label,why,question,direct})=>{
    const search='https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords:person.name+' '+job.company});
    const info=person.v45?'Reviewed profile':person.imported?'Imported connection':person.own?'Personal contact':(person.selfReported?'Self-reported · checked ':'Source checked · ')+dateStamp(person.lastChecked);
    return '<article><small>'+esc(label)+' · '+esc(info)+'</small><strong>'+esc(person.name)+' · '+esc(person.title||'Role unconfirmed')+'</strong>'+
      '<p>'+esc(why)+'</p><p>“'+esc(question)+'”</p><div class="sj-actions">'+
      '<a class="text-button" href="'+esc(direct||search)+'" rel="noopener noreferrer" target="_blank">'+(direct?'LinkedIn profile':'Search LinkedIn')+' ↗</a>'+
      (person.id?'<button type="button" class="text-button" data-action="person" data-id="'+esc(person.id)+'">Plan a conversation</button>':'')+
      action(question,person.imported?'':person.name)+'</div></article>';
  });
  const jobCue=picks.length?null:conversationCue(networkEvidence(profile),{},job.title);
  const question=jobCue?.question||'For the '+job.title+' role at '+job.company+', which project best shows what your team works on?';
  return '<section class="sj-people"><h3>Who could I speak to?</h3>'+
    (candidates.length?candidates[0]+(candidates.length>1?'<details><summary>Other people to consider</summary>'+candidates.slice(1).join('')+'</details>':'')+
    '<small>Check their current role before reaching out. Involvement in this vacancy is unconfirmed.</small>':
    '<p>No contact confirmed here yet. Start with a graduate or someone in a similar role at '+company+'.</p>'+(jobCue?'<small>'+esc(jobCue.reason)+'</small>':'')+'<p>“'+esc(question)+'”</p><div class="sj-actions">'+
    '<a class="text-button" href="https://www.linkedin.com/search/results/people/?'+esc(String(new URLSearchParams({keywords:job.company+' '+job.title})))+'" target="_blank" rel="noopener noreferrer">Search LinkedIn ↗</a>'+action(question)+'</div>')+
    '<button type="button" class="text-button" data-action="radar-people" data-role="'+title+'" data-company="'+company+
    '" data-url="'+esc(job.url)+'" data-location="'+esc(job.location)+'">Browse contacts at '+company+'</button></section>';
}
