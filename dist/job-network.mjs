import {escapeHtml as esc} from './core.mjs';
import {mentionsSchool} from './account/schools.mjs';
import {normCompany,possibleTeamLead} from './social-capital.mjs';
import {uniqueContacts,contactProfile} from './conversation-step.mjs';
import {networkEvidence,conversationCue} from './network-evidence.mjs';
import {roleContactFit} from './role-contact-fit.mjs';

const text = s => String(s || '').replace(/\s+/g,' ').trim();
const teams = [
  [/marketing|growth|brand|campaign/i,'Marketing'],
  [/supply chain|logistics|procurement/i,'Supply Chain'],
  [/finance|financial|fp&a|accounting/i,'Finance'],
  [/cyber|information security/i,'Information Security'],
  [/data science|machine learning/i,'Data Science'],
  [/analytics|data analyst|business intelligence/i,'Analytics'],
  [/software|engineer|developer/i,'Engineering'],
  [/product/i,'Product'], [/sales/i,'Sales'], [/operations/i,'Operations'],
  [/recruit|human resources/i,'Human Resources'], [/design/i,'Design']
];
export function teamFor(title) {
  return teams.find(([rx])=>rx.test(title))?.[1] || '';
}
export function networkButton(job,back=''){
  const company=text(job.company || job.employer);
  if(!company || !text(job.title))return '';
  return `<button type="button" class="text-button atlas-connect" data-action="job-network"
    data-employer="${esc(company)}" data-role="${esc(job.title)}" data-back="${esc(back)}"
    data-url="${esc(job.url)}" data-location="${esc(job.location)}"
    aria-haspopup="dialog">Find managers &amp; alumni <span aria-hidden="true">→</span></button>`;
}
function profileLink(value){
  try{
    const u=new URL(value);
    if(u.protocol==='https:' && /^(www\.)?linkedin\.com$/.test(u.host) && /^\/in\/[\w%.-]+\/?$/.test(u.pathname))
      return 'https://www.linkedin.com'+u.pathname;
  }catch{}
  return '';
}
// Rate the evidence in the visible preview, never the person or their hiring authority.
export function profileEvidence({title='',description='',company:listed},company,school=''){
  const target=normCompany(company);
  const same=value=>!!target && normCompany(value)===target;
  const headline=title.replace(/\s*\|\s*LinkedIn.*$/i,'').split(/\s+[-–—]\s+/).slice(1).join(' - ');
  const fields=description.split(/[·|•;\n]|\s+(?=(?:Experience|Education|Location):)/i).map(s=>s.trim());
  const preview=title+' '+description;
  const words=s=>' '+normCompany(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
  const mentioned=!!target && words(preview).includes(words(company));
  const past=!!target && preview.split(/[·|•;\n]/).some(part=>
    /\b(former(?:ly)?|previously|past employer|ex[- ]|left |worked at )/i.test(part) && words(part).includes(words(company)));
  const headlineCompany=same(headline) || same(headline.split(/\s+(?:at|@)\s+/i).at(-1));
  const employer=!past && (same(listed) || headlineCompany ||
    fields.some(field=>/^experience\s*:/i.test(field) && same(field.replace(/^experience\s*:/i,''))) ||
    same(fields[0]));
  const education=!!school && fields.some(field=>
    /^(?:education|university|college|school)\s*:/i.test(field) && mentionsSchool(field.replace(/^[^:]+:/,''),school));
  const conflictingHeadline=headline && !headlineCompany && /\s+(?:at|@)\s+/i.test(headline);
  const level=employer && education && !conflictingHeadline?'strong':employer || education?'partial':'unclear';
  return {
    level,
    label:!school && employer?'Company match':{strong:'Strong match',partial:'Partial match',unclear:'Unclear'}[level],
    employer:employer && conflictingHeadline?'Check current company':employer?'Company listed':past?'Possible past employer':mentioned?'Company mentioned':'Company not shown',
    education:!school?'School not selected':education?'Education listed':mentionsSchool(preview,school)?'School mentioned':'School not shown'
  };
}
function evidenceBadge(item,company,school){
  const evidence=profileEvidence(item,company,school);
  return `<div class="atlas-evidence"><span class="atlas-match atlas-match-${evidence.level}">${evidence.label}</span><span>${evidence.employer} · ${evidence.education}</span></div>`;
}

export function contactsFor(company,team,contacts,school='',limit=6,job={}){
  const employer=normCompany(company),rows=[];
  if(!employer)return rows;
  const context={company,title:job.title||team,url:job.url,location:job.location};
  for(const p of uniqueContacts(contacts.filter(p=>normCompany(p?.company)===employer))){
    const url=contactProfile(p);
    const title=text(p.title);
    if(Object.hasOwn(p,'v45')){
      const fit=roleContactFit(context,p,school);
      if(!fit)continue;
      // Fit reviewed peers between alumni and recruiting without changing
      // the relative order or meaning of local and imported records.
      const rank={manager:0,alumni:1,peer:1.5,recruiter:2}[fit.kind];
      rows.push({name:p.name,company:p.company,title,focus:p.focus,url,rank,reason:fit.reason,kind:fit.kind,
        score:fit.score,id:p.id,source:'Reviewed profile · Hiring responsibility unconfirmed',
        description:fit.education?'Education: '+fit.education:''});
      continue;
    }
    const relevant=team && (teamFor(title)===team || title.toLowerCase().includes(team.toLowerCase()));
    const recruiter=/recruit|talent acquisition/i.test(title);
    const manager=possibleTeamLead(title);
    const education=school&&(p.education?.schools||[]).find(s=>typeof s==='string'&&mentionsSchool(s,school));
    const alumni=education||(/\b(alumnus|alumna|alum|alumni|graduate)\b/i.test(title)&&mentionsSchool(title,school));
    const [rank,reason,kind]=recruiter?[2,'Recruiting contact','recruiter']:
      manager&&relevant?[0,'Possible team lead','manager']:alumni?[1,education?'Education listed':'School mentioned in title','alumni']:
      relevant?[3,'Related team','peer']:[4,'Same employer','peer'];
    const source=p.imported?'Your imported connections':p.own?'Your contacts':p.lastChecked?(p.selfReported?'Self-reported · checked ':'Directory · ')+p.lastChecked:'Directory';
    rows.push({name:p.name,company:p.company,title,focus:p.focus,url,rank,reason,kind,source,description:education?'Education: '+education:''});
  }
  return rows.sort((a,b)=>{
    if(a.rank!==b.rank)return a.rank-b.rank;
    if(!a.id||!b.id)return Number(!!a.id)-Number(!!b.id);
    return b.score-a.score||a.id.localeCompare(b.id);
  }).slice(0,limit);
}
export function message({company,role,name,kind,background,topic,short,school=''}){
  const opportunity=text(role)?'the '+text(role)+' role':'opportunities';
  const hello=text(name)?'Hi '+text(name)+',':'Hello,';
  const intro=text(background)?' '+text(background).replace(/[.!?]+$/,'')+'.':'';
  const question={
    manager:'the skills that make a new team member effective in their first few months',
    alumni:school?'your path from '+school+' to '+company+' and what helped you get started':'what helped you get started in your field',
    recruiter:'what makes an application stand out for roles like this',
    peer:'what the work looks like day to day'
  }[kind];
  const ask=text(topic).replace(/[.?!]+$/,'')||question;
  if(short){
    return [
      hello+' I’m exploring '+opportunity+' at '+company+'. I’d love to connect and hear about '+ask+'.',
      hello+' Could we connect? I’d love to hear about '+ask+' at '+company+'.',
      hello+' Could we connect? I’d love to hear about '+ask+'.',
      hello+' I’m exploring opportunities at '+company+'. Could we connect?',
      'Hello, I’d love to hear about your work. Could we connect?'
    ].find(note=>note.length<=200);
  }
  return hello+'\n\n'+(intro?intro.trim()+' ':'')+'I’m exploring '+opportunity+' at '+company+'. I’d love to hear about '+ask+'.\n\nWould you be open to a 15-minute coffee chat or video call next week? Thanks for considering it!';
}
function lookupButton(kind,label,brand){
  return `<button type="button" class="atlas-lookup" data-lookup="${kind}" aria-label="Search ${brand} for ${label}" aria-describedby="atlas-budget" disabled>
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/>
    </svg>Search ${brand}
    <span class="atlas-credit" aria-hidden="true">
      <svg width="22" height="19" viewBox="0 0 24 20" fill="none">
        <path d="M1 7 6 1h12l5 6-11 12Z" fill="#ffcb41" stroke="#a86300" stroke-linejoin="round"/>
        <path d="m1 7 11 12L8 7Zm22 0L12 19l4-12Z" fill="#d88605"/>
        <path d="m6 1 2 6 4-6 4 6 2-6Z" fill="#fff8c0"/>
        <path d="M1 7h22M6 1l2 6 4 12 4-12 2-6" stroke="#fff4a5" stroke-linejoin="round"/>
      </svg>
    </span>
  </button>`;
}

export function showNetwork(modal,openModal,job,profile,contacts,searchPeople,inJobs=false,localOnly=false){
  const brand=inJobs?'Z2.0ai':'HydraStack';
  const {employer:company,role,back}=job;
  const team=teamFor(role);
  const rows=contactsFor(company,team,contacts,text(profile.university),localOnly?Infinity:6,
    {title:role,url:job.url,location:job.location});
  const who=text(profile.name);
  const school=text(profile.university);
  const degree=text(profile.degree);
  const interest=profile.skills?.slice(0,2).join(' and ');
  const bio=degree && school ? 'My academic background is '+degree+' at '+school :
    interest?'I’m interested in '+interest:degree?'My academic background is '+degree:'';
  const background=[who && 'I’m '+who,bio].filter(Boolean).join('. ');
  openModal('Find people at '+company,`
  <section class="coffee">
    ${back?`<button class="text-button" data-action="job" data-id="${esc(back)}">← Back to job</button>`:''}
    <p class="coffee-role">${esc(role||company)}</p>
    ${searchPeople?`
      <label>Team to search for<input data-team maxlength="80" value="${esc(team)}" placeholder="Optional, e.g. Operations"></label>
      <small id="atlas-budget" data-budget aria-live="polite">Checking your free search allowance…</small>
      <div class="coffee-search">${[['manager','Potential hiring managers'],['alumni','Alumni'],['recruiter','Recruiters']].map(([kind,label])=>`
        <div data-group="${kind}">${kind==='alumni'?`<div><strong>Alumni</strong>
          <label>University or college<input data-school maxlength="120" value="${esc(school)}" placeholder="Enter your school to search"></label>
          <small>Search for alumni at this company. <a href="/account/?view=workspace&amp;from=jobs">Edit profile</a></small></div>`:`<strong>${label}</strong>`}${lookupButton(kind,label,brand)}</div>`).join('')}</div>
      <div data-matches hidden></div>`:localOnly?'<small>Using contacts available on this device. Check their current role before reaching out.</small>':`<a href="/account/">Sign in to search ${brand}</a>`}
    ${rows.length?`<h3>Contacts to check</h3>`+rows.map((p,i)=>`<div class="coffee-contact">
      <div><strong>${esc(p.name)}</strong> · ${esc(p.title)}${p.url?evidenceBadge(p,company,school):''}<small>${esc(p.reason)} · ${esc(p.source)}</small></div>
      ${p.url?`<a target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">Profile ↗</a>`:''}
      <button class="text-button" data-contact="${i}">Draft</button></div>`).join(''):
      '<small>No employer match in your available contacts. Enter a name below to draft a message.</small>'}
    <h3>Write a coffee chat message</h3>
    <div class="coffee-pair">
      <label>First name<input data-name maxlength="70" placeholder="Name from profile"></label>
      <label>Contact type<select data-kind><option value="manager">Team lead</option><option value="alumni">Alumni</option><option value="recruiter">Recruiter</option><option value="peer">Colleague</option></select></label>
    </div>
    <label>Your introduction<input data-intro maxlength="240" value="${esc(background)}"></label>
    <div class="coffee-cue" data-cue aria-live="polite" hidden>
      <small data-cue-reason></small>
      <p data-cue-question></p>
      <button type="button" class="text-button" data-use-topic>Use this topic</button>
    </div>
    <label>What you’d like to learn about<textarea data-topic rows="2" maxlength="190" placeholder="e.g. your move from consulting into product"></textarea></label>
    <div class="coffee-actions"><button class="btn primary" data-generate>Draft coffee chat</button><button class="btn outline" data-short>Connection note</button></div>
    <label>Editable message<textarea data-output rows="7" placeholder="Choose a draft above."></textarea></label>
    <div class="coffee-actions"><button class="btn outline" data-clipboard disabled>Copy message</button><span role="status"></span></div>
    <small>Drafts stay in this window. Generating again replaces your edits. Nothing is sent automatically.</small>
  </section>`,inJobs?'Z2.0ai · Networking':'HydraStack · Networking');
  const panel=modal.querySelector('.coffee');
  const at=selector=>panel.querySelector(selector);
  const name=at('[data-name]'),kind=at('[data-kind]'),out=at('[data-output]'),copy=at('[data-clipboard]'),status=at('[role=status]');
  const topic=at('[data-topic]'),useTopic=at('[data-use-topic]'),suggestion=at('[data-cue]');
  const evidence=networkEvidence(profile);
  let draftSchool='',cue,previousTopic,lastDraft='';
  const edited=()=>Boolean(out.value&&out.value!==lastDraft);
  function topicLabel(){
    useTopic.textContent=previousTopic!==undefined ? (previousTopic?'Restore my topic':'Remove topic') :
      topic.value?'Replace topic':'Use this topic';
  }
  function suggest(person={}){
    const listed=text(person.title).split(/\s+(?:at|@)\s+/i)[0];
    const past=/\b(?:former(?:ly)?|previously|ex[- ])\b/i.test(listed);
    const title=past||normCompany(listed)===normCompany(company)?'':listed;
    const next=conversationCue(evidence,{title,focus:person.focus||'',company},role);
    // A different person may need a different prompt. Keep anything the writer typed.
    if(previousTopic!==undefined && next?.topic!==cue?.topic){
      topic.value=previousTopic;
      previousTopic=undefined;
    }
    cue=next;
    suggestion.hidden=!cue;
    at('[data-cue-reason]').textContent=cue?.reason||'';
    at('[data-cue-question]').textContent=cue?.question||'';
    topicLabel();
  }
  suggest();
  name.oninput=()=>{
    draftSchool='';
    suggest();
    if(out.value)status.textContent='Previous message kept. Check the recipient before copying.';
  };
  topic.oninput=()=>{previousTopic=undefined;topicLabel();};
  useTopic.onclick=()=>{
    if(!cue)return;
    if(previousTopic===undefined){
      previousTopic=topic.value;
      topic.value=cue.topic;
    }else{
      topic.value=previousTopic;
      previousTopic=undefined;
    }
    topicLabel();
    topic.focus();
  };
  function count(){
    copy.disabled=!out.value.trim();
    status.textContent=Array.from(out.value).length+' characters';
    at('[data-generate]').textContent=edited()?'Replace with coffee chat':'Draft coffee chat';
    at('[data-short]').textContent=edited()?'Replace with note':'Connection note';
  }
  out.oninput=count;
  function generate(short){
    lastDraft=message({company,role,name:name.value,kind:kind.value,school:draftSchool,background:at('[data-intro]').value,topic:topic.value,short});
    out.value=lastDraft;
    count();out.focus();out.scrollIntoView({block:'nearest'});
  }
  function selectContact(person,university,quick=false){
    draftSchool=university;
    name.value=text(person.name).split(' ')[0].slice(0,70);
    kind.value=person.kind;
    suggest(person);
    if(quick&&!edited())return generate(false);
    if(out.value)status.textContent='Previous message kept. Check the recipient before copying.';
    name.focus();
  }
  if(searchPeople)installLookup(panel,searchPeople,company,selectContact,brand);
  for(const button of panel.querySelectorAll('[data-contact]'))button.onclick=()=>{
    const p=rows[button.dataset.contact];
    selectContact(p,p.description?school:'',true);
  };
  at('[data-generate]').onclick=()=>generate(false);
  at('[data-short]').onclick=()=>generate(true);
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(out.value);status.textContent='Copied';}
    catch{out.focus();out.select();status.textContent='Selected. Use your device’s copy command.';}
  };
}

export function budgetLabel(data,brand='HydraStack'){
  if(data.status==='disabled')return brand+' search is off.';
  if(data.poolEmpty || data.status==='pool')return 'The shared monthly limit has been reached. Try again next month.';
  if(data.remaining===0 || data.status==='personal')return 'You’ve used all five searches this week. Your allowance resets on '+data.reset+' UTC.';
  if(data.status==='busy')return 'A search is already in progress. Reopen this panel when it finishes.';
  if(data.status==='unavailable' && Number.isInteger(data.remaining))return 'Search unavailable. '+data.remaining+' of 5 searches left this week. Please try again later.';
  if(data.status==='unavailable')return brand+' is unavailable. Reopen to check remaining searches.';
  return data.remaining+' of 5 searches left this week across all categories. Only searches that return profiles use a credit. Shared monthly limit applies. Resets Monday, '+data.reset+' UTC.';
}

function installLookup(panel,lookup,company,selectContact,brand){
  const budget=panel.querySelector('[data-budget]'), matches=panel.querySelector('[data-matches]');
  const buttons=panel.querySelectorAll('[data-lookup]');
  const team=panel.querySelector('[data-team]');
  const school=panel.querySelector('[data-school]');
  let available=false;
  function refresh(){
    for(const b of buttons)b.disabled=!available || (b.dataset.lookup==='alumni' && !/\p{L}/u.test(school.value));
  }
  school.oninput=()=>{
    if(matches.dataset.resultKind==='alumni'){
      matches.hidden=true;
      matches.replaceChildren();
    }
    refresh();
  };
  async function run(button){
    const alumni=button?.dataset.lookup==='alumni';
    const university=text(school.value);
    if(button && (!available || (alumni && !university)))return;
    available=false;
    school.disabled=true;
    for(const b of buttons)b.disabled=true;
    matches.hidden=true;
    matches.replaceChildren();
    if(button)budget.textContent='Looking for public profiles…';
    let data;
    try{
      data=await lookup(button?{action:'search',company,kind:button.dataset.lookup,...(alumni?{university}: {team:team.value})}:{action:'quota'});
    }catch{data={status:'unavailable'};}
    if(!panel.isConnected)return;
    budget.textContent=budgetLabel(data,brand);
    school.disabled=false;
    available=['ready','done','unavailable'].includes(data.status)&&data.remaining>0&&!data.poolEmpty;
    refresh();
    if(data.status!=='done')return;
    matches.dataset.resultKind=button.dataset.lookup;
    matches.hidden=false;
    const heading=document.createElement('h3');
    heading.textContent=button.parentElement.querySelector('strong').textContent+' · '+company;
    if(alumni)heading.textContent+=' · '+university;
    else if(university)heading.textContent+=' · Comparing with '+university;
    matches.append(heading);
    const note=document.createElement('small');
    note.textContent='No profiles found. No personal credit used. Try another category.';
    matches.append(note);
    for(const item of data.results){
      const url=profileLink(item.url);
      if(!url)continue;
      note.textContent='Match labels reflect the profile preview. Confirm current employment and education on LinkedIn. Results disappear when you close this window.';
      const card=document.createElement('div'),body=document.createElement('div'),link=document.createElement('a'),summary=document.createElement('small');
      card.className='coffee-contact';
      link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=item.title;
      summary.textContent=item.description;
      body.append(link);
      body.insertAdjacentHTML('beforeend',evidenceBadge(item,company,university));
      body.append(summary);
      const use=document.createElement('button');
      use.type='button';use.className='text-button';use.textContent='Prepare draft';
      use.onclick=()=>{
        // Use the public headline only. Never take a topic from the name or snippet.
        const [name,...headline]=text(item.title).replace(/\s*\|\s*LinkedIn.*$/i,'').split(/\s+[-–—|]\s+/);
        const confirmed=alumni && profileEvidence(item,company,university).education==='Education listed';
        selectContact({name,title:headline[0],kind:button.dataset.lookup},confirmed?university:'');
      };
      card.append(body,use);matches.append(card);
    }
    matches.scrollIntoView({block:'nearest'});
  }
  for(const b of buttons)b.onclick=()=>run(b);
  run();
}
