import {escapeHtml as esc} from './core.mjs';
import {normCompany} from './social-capital.mjs';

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
    aria-haspopup="dialog">Find managers &amp; UCI alumni <span aria-hidden="true">→</span></button>`;
}
export function searchLinks(company,team,kind){
  const quote=s=>'"'+text(s).replace(/["\\]/g,'')+'"';
  const terms={
    manager:'(manager OR director OR "head of")',
    alumni:'("UC Irvine" OR "University of California, Irvine" OR UCI)',
    recruiter:'(recruiter OR "talent acquisition")'
  };
  const keywords=[quote(company),team && kind==='manager'?quote(team):'',terms[kind]].filter(Boolean).join(' ');
  return {
    linkedin:'https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords}),
    web:'https://search.brave.com/search?'+new URLSearchParams({q:'site:linkedin.com/in/ '+keywords})
  };
}
function profileLink(value){
  try{
    const u=new URL(value);
    if(u.protocol==='https:' && /^(www\.)?linkedin\.com$/.test(u.host) && /^\/in\/[\w%.-]+\/?$/.test(u.pathname))
      return 'https://www.linkedin.com'+u.pathname;
  }catch{}
  return '';
}
export function contactsFor(company,team,contacts){
  const employer=normCompany(company),seen=new Set(),rows=[];
  if(!employer)return rows;
  for(const p of contacts){
    if(!p.name || normCompany(p.company)!==employer)continue;
    const url=profileLink(p.url);
    const id=text(p.name).toLowerCase();
    if(seen.has(id))continue;
    seen.add(id);
    const title=text(p.title);
    const relevant=team && (teamFor(title)===team || title.toLowerCase().includes(team.toLowerCase()));
    const recruiter=/recruit|talent acquisition/i.test(title);
    const manager=/\b(manager|director|vp|head of|supervisor)\b/i.test(title) && !/\b(project|account|product|programme?) manager\b/i.test(title);
    const alumni=/\b(uci|uc irvine|university of california,? irvine)\b/i.test(title);
    const [rank,reason,kind]=recruiter?[2,'Recruiting contact','recruiter']:
      manager&&relevant?[0,'Possible team lead','manager']:alumni?[1,'UCI mentioned in title','alumni']:
      relevant?[3,'Related team','peer']:[4,'Same employer','peer'];
    rows.push({name:p.name,title,url,rank,reason,kind,source:p.lastChecked?'Directory · '+p.lastChecked:'Your imported connections'});
  }
  return rows.sort((a,b)=>a.rank-b.rank).slice(0,6);
}
export function message({company,role,name,kind,background,topic,short}){
  const hello=text(name)?'Hi '+text(name)+',':'Hello,';
  const intro=text(background)?' '+text(background).replace(/[.!?]+$/,'')+'.':'';
  const question={
    manager:'the skills that make a new team member effective in their first few months',
    alumni:'your path from UCI to '+company+' and what helped you get started',
    recruiter:'what makes an application stand out for roles like this',
    peer:'what the work looks like day to day'
  }[kind];
  const ask=text(topic).replace(/[.?!]+$/,'')||question;
  if(short){
    const note=hello+' I’m exploring the '+role+' role at '+company+'. I’d love to connect and hear about '+ask+'.';
    return note.length<=200?note:hello+' I’m exploring opportunities at '+company+'. Could we connect? I’d love to hear about '+(kind==='alumni'?'your path from UCI':'your work there')+'.';
  }
  return hello+'\n\n'+(intro?intro.trim()+' ':'')+'I’m exploring the '+role+' role at '+company+'. I’d love to hear about '+ask+'.\n\nWould you be open to a 15-minute coffee chat or video call next week? Thanks for considering it!';
}
export function searchCounter(data){
  if(data.poolEmpty || data.status==='pool')return 'Paused';
  if(data.status==='personal')return '0/5';
  if(!Number.isInteger(data.remaining)||data.remaining<0||data.remaining>5)return '–';
  return data.remaining+'/5';
}

function lookupButton(kind,label){
  return `<button type="button" class="atlas-lookup" data-lookup="${kind}" aria-label="Search Atlas for ${label}" aria-describedby="atlas-budget" disabled>
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/>
    </svg>Search Atlas
    <span class="atlas-credit" aria-hidden="true">
      <svg width="18" height="16" viewBox="0 0 24 20" fill="none">
        <path d="M1 7 6 1h12l5 6-11 12Z" fill="#ffcb41" stroke="#a86300" stroke-linejoin="round"/>
        <path d="m1 7 11 12L8 7Zm22 0L12 19l4-12Z" fill="#d88605"/>
        <path d="m6 1 2 6 4-6 4 6 2-6Z" fill="#fff8c0"/>
        <path d="M1 7h22M6 1l2 6 4 12 4-12 2-6" stroke="#fff4a5" stroke-linejoin="round"/>
      </svg><span data-counter>…</span>
    </span>
  </button>`;
}

export function showNetwork(modal,openModal,job,profile,contacts,searchPeople){
  const {employer:company,role,back}=job;
  const team=teamFor(role);
  const rows=contactsFor(company,team,contacts);
  const who=text(profile.name);
  const school=text(profile.university);
  const degree=text(profile.degree);
  const interest=profile.skills?.slice(0,2).join(' and ');
  const bio=degree && school ? 'I’m studying '+degree+' at '+school :
    interest?'I’m interested in '+interest:degree?'My academic background is '+degree:'';
  const background=who && degree && school ? 'I’m '+who+', studying '+degree+' at '+school :
    [who && 'I’m '+who,bio].filter(Boolean).join('. ');
  openModal('Find people at '+company,`
  <section class="coffee">
    ${back?`<button class="text-button" data-action="job" data-id="${esc(back)}">← Back to job</button>`:''}
    <p class="coffee-role">${esc(role)}</p>
    <label>Team to search for<input data-team maxlength="80" value="${esc(team)}" placeholder="Optional, e.g. Operations"></label>
    ${searchPeople?'<small id="atlas-budget" data-budget aria-live="polite">Checking your free search allowance…</small>':''}
    <div class="coffee-search">${[['manager','Potential hiring managers'],['alumni','UCI alumni'],['recruiter','Recruiters']].map(([kind,label])=>`
      <div data-group="${kind}"><strong>${label}</strong>
        ${searchPeople?lookupButton(kind,label):''}
        <a target="_blank" rel="noopener noreferrer" aria-label="${label} on LinkedIn">LinkedIn ↗</a>
        <a target="_blank" rel="noopener noreferrer" aria-label="${label} on the web">Web ↗</a>
      </div>`).join('')}</div>
    <div data-matches hidden></div>
    <small>LinkedIn and Web links open separately and use no credits. Use the Current company filter on LinkedIn. Check current employer, team and education on the profile. A title alone can’t confirm who’s hiring.</small>
    ${rows.length?`<h3>Contacts to check</h3>`+rows.map((p,i)=>`<div class="coffee-contact">
      <div><strong>${esc(p.name)}</strong> · ${esc(p.title)}<small>${esc(p.reason)} · ${esc(p.source)}</small></div>
      ${p.url?`<a target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">Profile ↗</a>`:''}
      <button class="text-button" data-contact="${i}">Draft</button></div>`).join(''):
      '<small>No employer match in your available contacts. Find someone above, then enter their name below.</small>'}
    <h3>Write a coffee chat message</h3>
    <div class="coffee-pair">
      <label>First name<input data-name maxlength="70" placeholder="Name from profile"></label>
      <label>Contact type<select data-kind><option value="manager">Team lead</option><option value="alumni">Verified UCI alum</option><option value="recruiter">Recruiter</option><option value="peer">Colleague</option></select></label>
    </div>
    <label>Your introduction<input data-intro maxlength="240" value="${esc(background)}"></label>
    <label>What you’d like to learn about<input data-topic maxlength="190" placeholder="e.g. your move from consulting into product"></label>
    <div class="coffee-actions"><button class="btn primary" data-generate>Draft coffee chat</button><button class="btn outline" data-short>Connection note</button></div>
    <label>Editable message<textarea data-output rows="7" placeholder="Choose a draft above."></textarea></label>
    <div class="coffee-actions"><button class="btn outline" data-clipboard disabled>Copy message</button><span role="status"></span></div>
    <small>Drafts stay in this window. Generating again replaces your edits. Nothing is sent automatically.</small>
  </section>`,'ATLAS.ai · NETWORKING');
  const panel=modal.querySelector('.coffee');
  const at=selector=>panel.querySelector(selector);
  const name=at('[data-name]'),kind=at('[data-kind]'),out=at('[data-output]'),copy=at('[data-clipboard]'),status=at('[role=status]');
  function update(){
    for(const group of panel.querySelectorAll('[data-group]')){
      const links=searchLinks(company,at('[data-team]').value,group.dataset.group);
      const [li,web]=group.querySelectorAll('a');
      li.href=links.linkedin;web.href=links.web;
    }
  }
  update();
  at('[data-team]').oninput=update;
  if(searchPeople)installLookup(panel,searchPeople,company);
  function count(){
    copy.disabled=!out.value.trim();
    status.textContent=Array.from(out.value).length+' characters';
  }
  out.oninput=count;
  function generate(short){
    out.value=message({company,role,name:name.value,kind:kind.value,background:at('[data-intro]').value,topic:at('[data-topic]').value,short});
    count();out.focus();out.scrollIntoView({block:'nearest'});
  }
  for(const link of panel.querySelectorAll('[data-group] a'))link.onclick=()=>{kind.value=link.parentElement.dataset.group;};
  for(const button of panel.querySelectorAll('[data-contact]'))button.onclick=()=>{
    const p=rows[button.dataset.contact];
    name.value=text(p.name).split(' ')[0];kind.value=p.kind;
    at('[data-topic]').value='';generate(false);
  };
  at('[data-generate]').onclick=()=>generate(false);
  at('[data-short]').onclick=()=>generate(true);
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(out.value);status.textContent='Copied';}
    catch{out.focus();out.select();status.textContent='Selected. Use your device’s copy command.';}
  };
}

export function budgetLabel(data){
  if(data.status==='disabled')return 'Atlas search is off. LinkedIn and Web searches are still available.';
  if(data.poolEmpty || data.status==='pool')return 'The shared free allowance has been used. Try again next month or use the links below.';
  if(data.remaining===0 || data.status==='personal')return 'You’ve used all five searches. Your allowance resets on '+data.reset+' UTC.';
  if(data.status==='unavailable')return 'Atlas is unavailable. Use the links below. Reopen to check remaining searches.';
  return data.remaining+' of 5 searches left across all categories this month. Each attempt uses one, even without results. Shared limit applies. Resets '+data.reset+' UTC.';
}

function installLookup(panel,lookup,company){
  const budget=panel.querySelector('[data-budget]'), matches=panel.querySelector('[data-matches]');
  const buttons=panel.querySelectorAll('[data-lookup]');
  const team=panel.querySelector('[data-team]');
  async function run(button){
    for(const b of buttons){
      b.disabled=true;
      b.querySelector('[data-counter]').textContent='…';
    }
    matches.hidden=true;
    matches.replaceChildren();
    if(button)budget.textContent='Looking for public profiles…';
    let data;
    try{
      data=await lookup(button?{action:'search',company,kind:button.dataset.lookup,team:team.value}:{action:'quota'});
    }catch{data={status:'unavailable'};}
    if(!panel.isConnected)return;
    budget.textContent=budgetLabel(data);
    const enabled=['ready','done'].includes(data.status)&&data.remaining>0&&!data.poolEmpty;
    for(const b of buttons){
      b.disabled=!enabled;
      b.querySelector('[data-counter]').textContent=searchCounter(data);
    }
    if(data.status!=='done')return;
    matches.hidden=false;
    const heading=document.createElement('h3');
    heading.textContent=button.parentElement.querySelector('strong').textContent+' · '+company;
    matches.append(heading);
    const note=document.createElement('small');
    note.textContent='No public profiles found. Try the external links.';
    matches.append(note);
    for(const item of data.results){
      const url=profileLink(item.url);
      if(!url)continue;
      note.textContent='Public search results. Check employment and education before drafting. Results disappear when you close this window.';
      const card=document.createElement('div'),body=document.createElement('div'),link=document.createElement('a'),summary=document.createElement('small');
      card.className='coffee-contact';
      link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=item.title;
      summary.textContent=item.description;
      body.append(link,summary);
      const use=document.createElement('button');
      use.type='button';use.className='text-button';use.textContent='Prepare draft';
      use.onclick=()=>{
        const name=panel.querySelector('[data-name]');
        name.value=item.title.trim().split(/\s+/)[0].slice(0,70);
        panel.querySelector('[data-kind]').value=button.dataset.lookup;
        name.focus();
      };
      card.append(body,use);matches.append(card);
    }
    matches.scrollIntoView({block:'nearest'});
  }
  for(const b of buttons)b.onclick=()=>run(b);
  run();
}
