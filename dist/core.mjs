export const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeUrl(v){try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}}
export const storageKey=id=>`hydra-stack-demo-v1:${id}`;
export const initialState=profile=>({profile:structuredClone(profile),leads:{},meetings:[],tasks:[],drafts:{},onboarded:false});
export function updateLead(state,id,changes){return {...state,leads:{...state.leads,[id]:{...state.leads[id],...changes}}};}
export function eligibility(job,profile){if(job.id==='anduril-finance-data-2027'&&profile.graduation&&(profile.graduation<'2027-12'||profile.graduation>'2028-06'))return 'Graduation mismatch: snapshot asks for December 2027–June 2028. Confirm with the employer.';return job.start==='August 2027'?'August 2027 start is stated in the snapshot. Confirm programme eligibility and availability.':'Start timing is unconfirmed. Do not assume compatibility with your graduation date.';}
export function rankJobs(list,profile){return list.map(j=>{const matched=j.tags.filter(t=>profile.skills.some(s=>s.toLowerCase()===t.toLowerCase()));let score=matched.length*3;if(profile.focus.startsWith('Marketing')&&j.tags.includes('Marketing'))score+=5;if(profile.focus.startsWith('Finance')&&j.tags.includes('Finance'))score+=5;if(profile.focus.startsWith('Data')&&j.tags.includes('SQL'))score+=5;if(profile.focus.startsWith('Operations')&&/\b(?:operations|supply chain|logistics|procurement|process)\b/i.test([j.title,...j.tags].join(' ')))score+=5;if(j.region===profile.location)score+=1;if(j.start==='August 2027')score+=1;if(j.id==='anduril-finance-data-2027'&&profile.graduation&&(profile.graduation<'2027-12'||profile.graduation>'2028-06'))score-=20;return {...j,score,reasons:matched.length?matched.map(s=>`${s} overlaps with your profile`):['Explore this adjacent career path'],fit:score>=10?'Strong skill overlap':score>=5?'Worth exploring':'Adjacent opportunity'};}).sort((a,b)=>b.score-a.score);}
// Keep complete sentences even for unusually long job titles. A degree or
// school on file does not establish current enrolment or graduation status.
function draftText(value, limit){
  const text=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
  return text.length<=limit?text:'';
}
const givenName=value=>draftText(typeof value==='string'?value.trim().split(/\s+/)[0]:'',36);

function conversationTopic(person,profile){
  const title=draftText(person.title,180);
  const role=/^(role not listed|role unconfirmed|unknown|n\/a)$/i.test(title)?'':title;
  const company=draftText(person.company,180);
  const included=company&&role.toLowerCase().endsWith(' at '+company.toLowerCase());
  const at=company?' at '+company:'';
  const focus=draftText(profile.focus,100);
  const roles=draftText(profile.roles,80);
  const goal=focus&&!/^career exploration$/i.test(focus)?focus.replace(/ & /g,' and '):roles;
  const subject=role?'the '+(included?role.slice(0,-at.length):role)+' role':'your work';
  return {role, at, subject, interest:goal?' I’m exploring '+goal+'.':''};
}

export function connectionDraft(person,profile,cue){
  const {at,subject,interest}=conversationTopic(person,profile);
  const first=givenName(person.name),me=givenName(profile.name);
  const hello=(first?'Hi '+first:'Hello')+(me?', I’m '+me+'.':'!');
  if(cue){
    const line=' I’d love to hear about '+cue.topic;
    const notes=[hello+line+at+'. Could we connect?',hello+line+'. Could we connect?',
      'Hello! I’m interested in '+cue.label+'. Would you be open to connecting?'];
    return notes.find(note=>note.length<=200);
  }
  return [
    hello+interest+' I’d love to learn about '+subject+at+'. Could we connect?',
    hello+' I’d love to learn about '+subject+at+'. Could we connect?',
    hello+' I’d love to learn about your work'+at+'. Could we connect?',
    hello+' Would you be open to connecting?'
  ].find(note=>note.length<=200);
}

export function followupDraft(person,profile,cue){
  const {role,at,subject,interest}=conversationTopic(person,profile);
  const first=givenName(person.name);
  const intro='Thanks for connecting'+(first?', '+first:'')+'!';
  if(cue)return intro+' '+cue.question;
  const question=/\b(recruiter|recruiting|talent acquisition)\b/i.test(role)
    ? 'What is one way a candidate can demonstrate relevant experience?'
    : /\b(marketing|campaigns?|advertising)\b/i.test(role)
    ? 'Which measures help you decide whether to change a campaign?'
    : /\b(data|analytics|analyst)\b/i.test(role)
    ? 'Could you share an example of a decision your analysis helped inform?'
    : 'Which part of that work would surprise someone new to the field?';
  return intro+interest+' I’d love to hear about '+subject+at+'. '+question;
}

export const selectEvidence=(all,ids)=>ids.map(id=>all.find(e=>e.id===id)).filter(Boolean);
export const storageNotice=(message,persistent)=>persistent?message:message+" Session only: browser storage is unavailable. Export before closing.";

export function addStylesheet(doc, id, href) {
  if (!doc?.head || doc.getElementById(id)) return false;
  const link = doc.createElement('link');
  Object.assign(link, {id, rel: 'stylesheet', href});
  doc.head.append(link);
  return true;
}
