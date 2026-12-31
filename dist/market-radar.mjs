// Local presentation only. The feed is unfiltered, so goals, skills, notes and
// contacts never become search terms in a background request.
import {escapeHtml as esc} from './core.mjs';
import {employerDirectory,briefMarkup} from './hydra-intel.mjs';
import {historyBadge} from './h1b.mjs';
import {regionalAtlas,regionalEvidence} from './regional-companies.mjs';
import {recent,companyNote} from './job-intelligence.mjs';
import {timing,timelineListings} from './role-outlook.mjs';
import {mentionsSchool} from './account/schools.mjs';
import {extraBriefs} from './briefing-items.mjs';
import {briefingFrame,playBriefing,snapshotLabel} from './briefing-player.mjs';

const sampleCompanies=regionalAtlas({}).companies;
const day=86400000;
const format=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const date=v=>format.format(new Date(v));
const valid=s=>typeof s==='string' && s.length<=160 && s.trim()===s && !!s && !/[<>\x00-\x1f]/.test(s);
const nameOf=j=>j.company||j.employer;
const noun=(n,s)=>n+' '+s+(n===1?'':s==='match'?'es':'s');
const action=(to,label,company='',extra='')=>'<button type="button" data-action="radar-'+to+'" data-company="'+esc(company)+'" '+extra+'>'+esc(label)+'</button>';
const opening=(job,label)=>action('jobs',label,nameOf(job),'data-keywords="'+esc(job.title.slice(0,100))+'"');
const item=(label,note,button)=>'<li><div><strong>'+esc(label)+'</strong><small>'+esc(note)+'</small></div>'+button+'</li>';

// Do not compare different coverage, a partial period, or a missing day as zero.
export function localChange(data,name,now=Date.now(),demo=false){
  const rows=demo?regionalEvidence.filter(e=>e.count&&sampleCompanies[name]?.evidence?.includes(e.id)).map(e=>[e.observed,e.count])
    :data?.employer===name&&Array.isArray(data.days)?data.days:[];
  const days=rows.filter(r=>Array.isArray(r)&&recent(r[0],demo?36500:11,now)&&Number.isSafeInteger(r[1])&&r[1]>0)
    .sort(([a],[b])=>a.localeCompare(b));
  if(!days.length||(!demo&&!recent(days.at(-1)[0],4,now))||new Set(days.map(r=>r[0])).size!==days.length)return null;
  const [last,count]=days.at(-1);
  const prev=demo?days[0]:days.find(([d])=>Date.parse(last)-Date.parse(d)===7*day);
  return {last,count,...(prev&&prev[0]!==last?{first:prev[0],previous:prev[1],delta:count-prev[1]}:{})};
}

function schoolContacts(directory,university){
  if(!university)return [];
  // School affiliations can be wider than alumni status. Show these as leads to check.
  return directory.filter(p=>[...(p.education?.schools||[]),p.school].some(s=>typeof s==='string'&&mentionsSchool(s,university)));
}

const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
function key(url){
  try{
    const u=new URL(url);
    if(u.protocol!=='https:'||u.username||u.password)return '';
    // The same ATS listing may appear on different Greenhouse domains.
    if(u.hostname==='boards.greenhouse.io')u.hostname='job-boards.greenhouse.io';
    return u.origin+u.pathname.replace(/\/$/,'');
  }catch{return '';}
}
const words=s=>new Set(norm(s).split(/[^\p{L}\p{N}+#]+/u).filter(s=>s.length>2&&!['and','the','for','career','exploration','with'].includes(s)));
export function briefingSignals({profile,leads={},matches=[],directory=[],rows=[],previous,now=Date.now()}){
  const from=previous>0&&previous<now?previous:now-7*day;
  const fresh=d=>Date.parse(d)>from&&Date.parse(d)<=now;
  const follows=Object.entries(leads).filter(([id,l])=>l?.type==='company'&&id.startsWith('company:')).map(([id])=>id.slice(8)).filter(valid);
  const saved=Object.values(leads).filter(l=>l?.posting&&l.type==='job'&&l.stage!=='Completed');
  const terms=words(profile.roles||profile.focus);
  const atFollowed=rows.filter(r=>fresh(r.discovered)&&follows.includes(nameOf(r)));
  const targeted=rows.filter(r=>fresh(r.discovered)&&[...words(r.title)].some(w=>terms.has(w)));
  const newlyPublished=matches.filter(j=>fresh(j.published));
  const repeated=[];
  for(const {posting,savedAt} of saved){
    if(!key(posting.url)||!posting.title)continue;
    const newer=[...rows,...matches].find(r=>nameOf(r)===posting.company&&norm(r.title)===norm(posting.title)&&
      key(r.url)&&key(r.url)!==key(posting.url)&&Date.parse(r.published||r.discovered)>Date.parse(savedAt)&&fresh(r.published||r.discovered));
    if(newer)repeated.push({posting,savedAt,newer});
  }
  const counts=new Map();
  for(const j of matches){
    for(const skill of new Set((j.skills||j.tags||[]).map(norm).filter(Boolean)))counts.set(skill,(counts.get(skill)||0)+1);
  }
  const practice=[...counts].filter(([s,n])=>n>1&&valid(s)).sort((a,b)=>b[1]-a[1])[0];
  const contacts=schoolContacts(directory,profile.university)
    .sort((a,b)=>Number(follows.includes(b.company))-Number(follows.includes(a.company)));
  return {from,follows,contacts,practice,targeted,atFollowed,newlyPublished,repeated};
}

export function daily(ctx,rows,observations,now){
  const {matches,demo,previous}=ctx;
  const {from,follows,contacts,practice,targeted,atFollowed,newlyPublished,repeated}=briefingSignals({...ctx,rows,now});
  const since=previous>0&&previous<now?'since '+date(from):'in the past 7 days';
  const lines=[];
  if(!demo&&newlyPublished.length){
    lines.push(item(noun(newlyPublished.length,'match')+' published '+since,
      'From the employer boards you checked. '+newlyPublished[0].title,action('matches','Review roles')));
  }else if(!demo&&targeted.length&&!atFollowed.includes(targeted[0])){
    const j=targeted[0];
    lines.push(item(noun(targeted.length,'related title')+' first seen '+since,
      j.title+' at '+nameOf(j)+' · Among the latest '+rows.length+' local adverts. First seen may differ from publication.',
      opening(j,'Review role')));
  }else if(!demo&&!matches.length&&!atFollowed.length&&rows.length){
    const j=rows[0];
    lines.push(item(j.title+' · '+nameOf(j),
      'Local example · Seen '+date(j.observed)+'. Check the experience requirement against a project you have completed.',
      opening(j,'Review example')));
  }else if(demo){
    lines.push(item('Explore a sample opening','Archived examples only. Check the original listing before applying.',action('matches','Explore roles')));
  }else{
    lines.push(item(matches.length?'Return to your shortlist':'Start with your target role',
      matches.length?matches[0].title+' · '+nameOf(matches[0]):'Review your preferences and check ten employer boards when you’re ready.',
      action('matches','My matches')));
  }
  if(!demo&&atFollowed.length){
    const j=atFollowed[0];
    lines.push(item(j.title+' · '+nameOf(j),
      'Followed employer · First seen '+date(j.discovered)+' in the latest '+rows.length+' local adverts. Publication date may differ.',
      opening(j,'Check listing')));
  }
  const rising=observations.filter(([,o])=>o?.delta>0);
  const [name,obs]=rising[0]||observations.find(([,o])=>o)||[];
  if(obs){
    lines.push(item((rising.length>1?rising.length+' employers advertising more · ':'')+name+' · '+noun(obs.count,'local advert')+' on '+date(obs.last),
      (obs.delta===undefined?'One observation only':obs.delta===0?'Unchanged since '+date(obs.first):Math.abs(obs.delta)+(obs.delta>0?' more':' fewer')+' than '+date(obs.first))+
      ' · '+(follows.length>3?'Sample of 3 followed employers':follows.length?'Following':demo?'Archived example':matches.length?'From your matches':'Local example')+'. Adverts do not measure hires.',action('open','Compare employers',name)));
  }else lines.push(item(follows.length?'Following '+noun(follows.length,'employer'):'Which companies are hiring?',
    follows.length?'No recent comparable count here. Review evidence for your employers.':'Compare local adverts and follow an employer to see changes here.',action('open','Hiring Radar')));
  if(repeated.length){
    const {posting,newer,savedAt}=repeated[0];
    const source=(url,link)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+link+' ↗</a>';
    lines.push('<li><details><summary>Possible repeat advert · '+esc(posting.company)+'</summary>'+
      '<p>'+esc(posting.title)+'</p><p>'+source(posting.url,'Saved listing')+' · Saved '+date(savedAt)+'</p>'+
      '<p>'+source(newer.url,'Later listing')+' · '+(newer.published?'Published ':'First seen ')+date(newer.published||newer.discovered)+
      (newer.location?' · '+esc(newer.location):'')+'</p><small>The titles match, but the links differ. Check dates and requirements. This could be a separate opening.</small></details>'+
      opening(newer,'Compare listings')+'</li>');
  }
  if(contacts.length){
    const p=contacts[0];
    lines.push(item(noun(contacts.length,'school connection')+' to check',p.name+' · '+p.company+' · Verify their affiliation before reaching out.',
      action('people','Find an introduction',p.company,'data-id="'+esc(p.id)+'"')));
  }else{
    lines.push(item('Find someone in your field','Explore a role or department without importing contacts.',action('people','Find people',follows[0])));
  }
  if(practice){
    const [key,n]=practice;
    const skill=matches.flatMap(j=>j.skills||j.tags||[]).find(s=>norm(s)===key);
    lines.push(item(skill+' appears in '+n+' of '+matches.length+(demo?' sample roles':' matches'),
      'Prepare a short example of how you used it and what changed.',action('practise','Practise '+skill,'','data-skill="'+esc(skill)+'"')));
  }
  lines.push(...extraBriefs(ctx,rows,observations,now));
  return '<ul class="mr-lines">'+lines.join('')+'</ul>';
}

// Each mount owns its read cache. Only checked public business information is
// cached. No model, employer board, credit-bearing search or collector is called.
let session=null, nextRender=0;
const pending=new Map();
export function configureMarket(readers){
  session?.cancel.abort();
  pending.clear();
  session=readers?{...readers,cancel:new AbortController(),cache:new Map(),selected:[]}:null;
}
function query(owner,key,fn){
  if(!owner||owner.cancel.signal.aborted)return Promise.resolve(null);
  const now=Date.now(), last=owner.cache.get(key);
  if(last&&now<last.until)return last.value;
  const signal=AbortSignal.any([owner.cancel.signal,AbortSignal.timeout(7000)]);
  const value=Promise.resolve().then(()=>signal.aborted?null:fn(signal)).then(result=>signal.aborted?null:result).catch(()=>null)
    .then(result=>{
      if(!result||result.error)owner.cache.delete(key);
      return result;
    });
  owner.cache.set(key,{value,until:now+300000});
  return value;
}
function observation(owner,name){
  return query(owner,'local:'+name,signal=>owner.readActivity({p_employer:name},signal));
}

export function market({state,customer,atlas,employer,event,directory=[],matches=[],demoJobs=[]},mode){
  const id=String(++nextRender);
  const demo=!customer;
  const following=Object.keys(state.leads||{}).filter(k=>k.startsWith('company:')&&state.leads[k]?.type==='company').map(k=>k.slice(8)).filter(valid);
  const snapshot=regionalAtlas(atlas||{});
  const ctx={owner:demo?null:session,profile:state.profile,leads:state.leads,tasks:state.tasks,event,following,employer,mode,demo,snapshot,directory,
    matches:demo?demoJobs:matches};
  pending.set(id,ctx);
  queueMicrotask(()=>pending.delete(id));
  return '<hs-market data-render="'+id+'" class="mr-'+esc(mode)+'"><p role="status">Preparing your '+(mode==='home'?'briefing':'comparison')+'…</p></hs-market>';
}

async function home(root,ctx){
  const {owner,following,demo,profile}=ctx;
  if(owner&&profile.id){
    const k='hs-briefing-visit:'+profile.id;
    if(!owner.visit){
      try{owner.visit={key:k,previous:Number(localStorage.getItem(k))||null};}
      catch{owner.visit={};}
    }
    ctx.previous=owner.visit.previous;
  }
  root.innerHTML=briefingFrame();
  root.addEventListener('click',event=>{
    const company=event.target.closest('[data-action="radar-open"]')?.dataset.company;
    if(owner&&valid(company))owner.selected=[company,...owner.selected.filter(n=>n!==company)].slice(0,2);
  });
  const fallback=demo?'DoorDash':ctx.matches[0]?.company;
  const shortlist=(following.length?following:[fallback]).filter(valid).slice(0,3);
  const [feed,counts]=await Promise.all([
    query(owner,'feed',signal=>owner.readFeed({keywords:'',company:'',place:'',page_number:1},signal)),
    Promise.all(shortlist.map(name=>observation(owner,name)))
  ]);
  if(!root.isConnected||owner?.cancel.signal.aborted)return;
  const now=Date.now();
  const rows=!feed?.error&&Array.isArray(feed?.data?.rows)?feed.data.rows.filter(r=>valid(r?.employer)&&typeof r.title==='string'&&Date.parse(r.observed)<=now&&now-Date.parse(r.observed)<day*2):[];
  if(rows.length&&owner?.visit?.key){
    try{localStorage.setItem(owner.visit.key,String(now));}catch{} // In-memory fallback in restricted browsers.
  }
  if(!demo&&owner&&!shortlist.length&&rows.length){
    const [related]=briefingSignals({...ctx,rows,now}).targeted;
    const company=(related||rows[0]).employer;
    shortlist.push(company);
    counts.push(await observation(owner,company));
    if(!root.isConnected||owner?.cancel.signal.aborted)return;
  }
  const observations=shortlist.map((name,i)=>[name,localChange(counts[i],name,now,demo)]);
  const content=root.querySelector('.mr-body');
  content.innerHTML=daily(ctx,rows,observations,now)+
    (!demo&&(!feed||feed.error)?'<small>Local listings could not be checked. Try Explore jobs for an update.</small>':'');
  root.stopPlayer=playBriefing(root,snapshotLabel(demo,feed?.error?null:feed?.data?.updated,now));
}


function trend(o){
  if(!o)return '<p>No recent local count to verify.</p>';
  const description=o.delta===undefined?'A second comparable date is needed.':
    (o.delta===0?'Unchanged':(o.delta>0?'+':'')+o.delta)+' from '+o.previous+' on '+date(o.first);
  return '<p><b>'+o.count.toLocaleString('en-GB')+'</b> on '+date(o.last)+'</p><small>'+description+'</small>';
}
function departments(row){
  if(!row)return '<p>No verified department breakdown.</p>';
  const byTeam=Object.entries(row.departments).filter(([,count])=>count>0).sort((a,b)=>b[1]-a[1]);
  return '<p>'+noun(row.openings,'tracked advert')+' · '+date(row.hiring_at)+'</p><div class="mr-chips">'+
    byTeam.map(([name,count])=>'<span>'+esc(name==='unknown'?'Unclassified':name)+' <b>'+count+'</b></span>').join('')+'</div>';
}
function source(ctx,name,row,now){
  const note=companyNote(name,'',now);
  const ids=new Set(ctx.snapshot.companies[name]?.evidence||[]);
  // The research archive also contains job adverts and applicant discussions.
  // Keep those out of the company news column.
  const archive=ctx.snapshot.evidence.filter(e=>e.url&&e.published&&(
    e.company===name||ids.has(e.id)&&/^https:\/\/(?:www[.])?(?:sec[.]gov\/|reuters[.]com\/business\/|[a-z0-9.-]+\/(?:newsroom|press-releases)\/)/i.test(e.url)
  ));
  const stories=[...(row?.edition?.facts||[]),...(note?[note]:[]),...archive].map(e=>({...e,date:e.date||e.published}))
    .filter(e=>recent(e.date,36500,now)&&/^https:\/\/[^@\s/]+\//.test(e.url)&&e.fact)
    .sort((a,b)=>b.date.localeCompare(a.date));
  const story=stories[0];
  if(!story)return '<p>No dated announcement to show.</p>';
  return '<p>'+esc(story.fact)+'</p><a target="_blank" rel="noopener noreferrer" href="'+esc(story.url)+'">'+
    esc(story.title||story.heading||story.source||'Read source')+' · '+date(story.date)+' ↗</a>';
}

export function seasonal(activity,name,now=Date.now()){
  const age=now-Date.parse(activity?.calculated);
  if(activity?.employer!==name||!(age>=0&&age<2*day)||activity.seasonal?.year!==2027)return '';
  const mix=timing(activity.seasonal.quarters);
  if(!mix.total)return '';
  return '<p>Sample of past adverts · '+date(activity.calculated)+'</p><div class="mr-chips">'+
    [3,0,1,2].map(i=>'<span>Q'+(i+1)+' '+(i===3?'2025':'2026')+' <b>'+(mix.counts[i]||'—')+'</b></span>').join('')+
    '</div><small>Partial archive. A dash means the sample is missing.</small>';
}

export function comparisonCard(ctx,name,now,observation,brief){
  const {following,directory,demo}=ctx;
  const local=localChange(observation,name,now,demo);
  const row=Array.isArray(brief)&&brief.length===1&&briefMarkup(brief[0],name,now)?brief[0]:null;
  const people=directory.filter(p=>p.company===name);
  const school=schoolContacts(people,ctx.profile.university);
  const followed=following.includes(name);
  const follow='<button type="button" data-action="save" data-type="company" data-id="company:'+esc(name)+'" aria-pressed="'+followed+
    '" aria-label="Follow '+esc(name)+'">'+(followed?'Following':'Follow employer')+'</button>';

  return '<div class="mr-buttons">'+follow+action('company','Company insights',name)+action('jobs',demo?'Sample roles':'View jobs',name)+'</div>'+
    '<section><h3>Local adverts · OC &amp; LA</h3>'+trend(local)+'</section>'+
    '<section><h3>Across departments</h3>'+departments(row)+'</section>'+
    '<section><h3>People to ask</h3><p>'+noun(people.length,'contact')+' in your directory'+
      (ctx.profile.university?' · '+noun(school.length,'school link'):'')+'</p>'+
      action('people',school.length?'Check school connections':'Explore people',name,school.length?'data-id="'+esc(school[0].id)+'"':'')+'</section>'+
    '<section><h3>Company news</h3>'+source(ctx,name,row,now)+'</section>'+
    '<section><h3>Sponsorship history</h3>'+(demo?'':historyBadge(name)||'')+
      '<small>'+(demo?'History is unavailable in the sample. ':'')+'Past approvals cannot confirm sponsorship for a vacancy.</small></section>'+
    '<section><h3>Seasonal patterns</h3><div class="mr-seasons"><p>No comparable quarterly sample.</p></div>'+
      (demo?'':'<details><summary>Quarterly forecast</summary><hs-wave-summary employer="'+esc(name)+'">Checking forecast…</hs-wave-summary></details>')+'</section>';
}

async function radar(root,ctx){
  const {owner,demo,following,snapshot}=ctx;
  const directory=demo?null:employerDirectory(await query(owner,'directory',signal=>owner.readIntel(signal,null)));
  if(!root.isConnected||owner?.cancel.signal.aborted)return;
  const names=demo?Object.keys(snapshot.companies):[...(directory?.names||[])];
  if(!names.length){
    root.innerHTML='<p role="status">Employer comparisons are unavailable right now.</p><button type="button" data-mr-retry>Try again</button> '+action('jobs',demo?'View sample roles':'Explore jobs');
    root.querySelector('[data-mr-retry]').onclick=()=>{
      owner?.cache.delete('directory');
      root.innerHTML='<p role="status">Checking employers…</p>';
      radar(root,ctx);
    };
    return;
  }
  const defaults=demo?['DoorDash','SpaceX']:[];
  const choices=[...new Set([ctx.employer,...(owner?.selected||[]),...following,...defaults,...ctx.matches.map(nameOf),...names])].filter(n=>names.includes(n));
  const selected=choices.slice(0,2);
  if(owner)owner.selected=selected;
  const options=names.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');
  root.innerHTML='<div class="mr-head"><h2>Compare employers</h2><span>'+(demo?'Archived examples':noun(names.length,'employer'))+'</span></div>'+
    '<p>Compare local job adverts with wider company research. The two counts cover different groups of jobs. Adverts can include reposts and do not measure hires.</p>'+
    '<details class="mr-follow"><summary>Followed employers ('+following.length+')</summary><div class="mr-buttons">'+
    (following.length?following.map(name=>names.includes(name)?'<button type="button" data-compare="'+esc(name)+'">'+esc(name)+'</button>':
      '<small>'+esc(name)+' · Outside this directory</small>').join(''):'<p>Follow a company below to include it in your daily briefing.</p>')+'</div></details>'+
    '<div class="mr-compare">'+selected.map((_,i)=>'<article><label>Employer '+(i+1)+'<select>'+options+'</select></label><div class="mr-report"></div></article>').join('')+'</div>'+
    '<p>News can inform your interview questions. It cannot establish the reason for a vacancy. Experimental forecasts describe advertising activity across teams, not your chance of getting hired.</p>';
  const selects=[...root.querySelectorAll('select')];
  function sync(){
    selects.forEach((s,i)=>{
      s.value=selected[i];
      for(const opt of s.options)opt.disabled=opt.value===selected[1-i];
    });
  }
  async function load(i){
    const name=selected[i];
    const report=selects[i].closest('article').querySelector('.mr-report');
    report.innerHTML='<p role="status">Checking employer evidence…</p>';
    const [obs,brief]=await Promise.all([
      observation(owner,name),query(owner,'intel:'+name,signal=>owner.readIntel(signal,name))
    ]);
    if(!report.isConnected||owner?.cancel.signal.aborted||selected[i]!==name)return;
    report.innerHTML=comparisonCard(ctx,name,Date.now(),obs,brief);
    if(!demo){
      const titles=await timelineListings(name);
      if(!report.isConnected||owner?.cancel.signal.aborted||selected[i]!==name)return;
      const summary=seasonal(titles?.activity,name);
      if(summary)report.querySelector('.mr-seasons').innerHTML=summary;
    }
  }
  sync();
  for(const [i,s] of selects.entries()){
    s.onchange=()=>{if(!names.includes(s.value)||s.value===selected[1-i])return sync();selected[i]=s.value;sync();load(i);};
    load(i);
  }
  root.querySelectorAll('button[data-compare]').forEach(button=>button.onclick=()=>{
    const name=button.dataset.compare;
    if(!selected.includes(name)){selected[0]=name;sync();load(0);}
    selects[selected.indexOf(name)].focus();
  });
}

if(typeof customElements!=='undefined'&&!customElements.get('hs-market')){
  customElements.define('hs-market',class extends HTMLElement{
    disconnectedCallback(){this.stopPlayer?.();this.stopPlayer=null;}
    connectedCallback(){
      const ctx=pending.get(this.dataset.render);
      if(!ctx)return;
      pending.delete(this.dataset.render);
      const render=ctx.mode==='home'?home:radar;
      render(this,ctx).catch(()=>{
        if(this.isConnected&&!ctx.owner?.cancel.signal.aborted)this.innerHTML='<p>Market research is unavailable. Please try again later.</p>'+action('jobs','Explore jobs');
      });
    }
  });
}
