// Local presentation only. The feed is unfiltered, so goals, skills, notes and
// contacts never become search terms in a background request.
import {escapeHtml as esc} from './core.mjs';
import {employerDirectory,briefMarkup} from './hydra-intel.mjs';
import {readReport,readTotals,validForecast} from './radar-data.mjs';
import {indexHistory,historyContent} from './h1b.mjs';
import {regionalAtlas,regionalEvidence} from './regional-companies.mjs';
import {recent,companyNote} from './job-intelligence.mjs';
import {timing} from './role-outlook.mjs';
import {normCompany} from './social-capital.mjs';
import {mentionsSchool} from './account/schools.mjs';
import {fetchDailyArticle,labourItems} from './labour-briefing.mjs';
import {extraBriefs} from './briefing-items.mjs';
import {companyLogo,installLogoFallback} from './company-logos.mjs';
import {mountBriefing,snapshotLabel} from './briefing-player.mjs';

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
  return directory.filter(p=>[...(p.education?.schools||[]),p.school].some(s=>
    typeof s==='string'&&mentionsSchool(s,university)&&(!p.v45||mentionsSchool(university,s))));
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

// Publication is a board fact. Discovery and observation only date our checks.
function roleHeadline(job,from,now,button,followed=false){
  const published=Date.parse(job.published);
  const company=nameOf(job),role='“'+job.title+'”';
  const note=followed?'You follow this employer. ':'';
  if(published<=now&&published>from&&now-published<7*day){
    return item(company+' has listed '+role+' as a new opening',
      note+'The employer published this opening on '+date(published)+'.',button);
  }
  const title=company+' listed '+role;
  if(published<=now)return item(title,note+'The employer published this opening on '+date(published)+'.',button);
  if(Date.parse(job.discovered)<=now)return item(title,
    note+'HydraStack first spotted this role on '+date(job.discovered)+'. The posting date is unconfirmed.',button);
  const checked=job.observed||job.checked;
  return item(title,note+(Date.parse(checked)<=now?'HydraStack checked the listing on '+date(checked)+'. ':'')+
    'Check the original advert for closing dates.',button);
}

export function daily(ctx,rows,observations,now){
  const {matches,demo}=ctx;
  const {from,follows,contacts,practice,targeted,atFollowed,newlyPublished,repeated}=briefingSignals({...ctx,rows,now});
  const lines=[];
  const newest=newlyPublished.slice().sort((a,b)=>Date.parse(b.published)-Date.parse(a.published))[0];
  const lead=newest||atFollowed[0]||targeted[0]||rows[0]||matches[0];
  if(demo){
    lines.push(item(lead?nameOf(lead)+' advertised “'+lead.title+'”':'Explore a sample opening',
      'This example comes from the archive. Check the employer’s site for current vacancies.',action('matches','Explore roles')));
  }else if(lead){
    lines.push(roleHeadline(lead,from,now,rows.includes(lead)?opening(lead,'Review role'):action('matches','Review matches'),
      follows.includes(nameOf(lead))));
  }else{
    lines.push(item('Which employers are advertising roles in your field?',
      'Review your preferences, then check employer boards for openings.',action('matches','My matches')));
  }
  const news=labourItems(now,ctx.article);
  lines.push(...news.splice(0,2));
  const followed=atFollowed.find(j=>nameOf(j)!==nameOf(lead)||norm(j.title)!==norm(lead.title));
  if(!demo&&followed)lines.push(roleHeadline(followed,from,now,opening(followed,'Check listing'),true));
  const [name,obs]=observations.find(([,o])=>o?.delta>0)||observations.find(([,o])=>o)||[];
  if(obs){
    const change=obs.delta===undefined?'This is the first available count.':
      obs.delta===0?'The count was the same on '+date(obs.first)+'.':
        'That’s '+Math.abs(obs.delta)+(obs.delta>0?' more':' fewer')+' than on '+date(obs.first)+'.';
    lines.push(item(name+' had '+noun(obs.count,'local job listing')+' on '+date(obs.last),
      (demo?'Archived example. ':'')+change+' The figures track adverts only.',action('open','Compare employers',name)));
  }else lines.push(item(follows.length?'You’re following '+noun(follows.length,'employer'):'Which companies are advertising more roles?',
    follows.length?'We don’t have comparable recent counts for these employers yet.':'Follow an employer in Hiring Radar to see changes here.',action('open','Hiring Radar')));
  if(news.length)lines.push(news.shift());
  if(repeated.length){
    const {posting,newer,savedAt}=repeated[0];
    const source=(url,link)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+link+' ↗</a>';
    lines.push('<li><details><summary>'+esc(posting.company)+' has a second link for the same job title</summary>'+
      '<p>'+esc(posting.title)+'</p><p>'+source(posting.url,'Saved listing')+' · Saved '+date(savedAt)+'</p>'+
      '<p>'+source(newer.url,'Later listing')+' · '+(newer.published?'Published ':'First seen ')+date(newer.published||newer.discovered)+
      (newer.location?' · '+esc(newer.location):'')+'</p><small>The titles match, but the links differ. Check dates and requirements. This could be a separate opening.</small></details>'+
      opening(newer,'Compare listings')+'</li>');
  }
  if(contacts.length){
    const p=contacts[0];
    lines.push(item(p.name+' may be a school connection at '+p.company,'Check their affiliation before you ask for an introduction.',
      action('people','Find an introduction',p.company,'data-id="'+esc(p.id)+'"')));
  }else{
    lines.push(item('Who works in your target field?','Search by role or department to find someone to speak to.',action('people','Find people',follows[0])));
  }
  if(practice){
    const [key,n]=practice;
    const skill=matches.flatMap(j=>j.skills||j.tags||[]).find(s=>norm(s)===key);
    lines.push(item(n+' of '+matches.length+(demo?' sample roles':' matches')+' mention '+skill,
      'Prepare a short example of how you used it and what changed.',action('practise','Practise '+skill,'','data-skill="'+esc(skill)+'"')));
  }
  lines.push(...news,...extraBriefs(ctx,rows,observations,now));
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
  return '<hs-market data-render="'+id+'" class="mr-'+esc(mode)+'"><p role="status">Preparing '+(mode==='home'?'your briefing':'Hiring Radar')+'…</p></hs-market>';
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
  const briefing=mountBriefing(root);
  root.stopBriefing=briefing.destroy;
  root.addEventListener('click',event=>{
    const company=event.target.closest('[data-action="radar-open"]')?.dataset.company;
    if(owner&&valid(company))owner.selected=[company];
  });
  const fallback=demo?'DoorDash':ctx.matches[0]?.company;
  const shortlist=(following.length?following:[fallback]).filter(valid).slice(0,3);
  const [feed,counts,article]=await Promise.all([
    query(owner,'feed',signal=>owner.readFeed({keywords:'',company:'',place:'',page_number:1},signal)),
    Promise.all(shortlist.map(name=>observation(owner,name))),
    demo||!root.ownerDocument?null:fetchDailyArticle()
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
  const content=daily({...ctx,article},rows,observations,now)+
    (!demo&&(!feed||feed.error)?'<small>Local listings could not be checked. Try Explore jobs for an update.</small>':'');
  briefing.show(content,snapshotLabel(demo,feed?.error?null:feed?.data?.updated,now));
}


// Each chart uses its own verified series. Never fill missing observations
// with zero, join across gaps, or infer a trend from unrelated employers.
function bars(label,values,type){
  const peak=Math.max(1,...values.map(([,n])=>n||0));
  return '<div class="mr-bars '+type+'" role="group" aria-label="'+esc(label)+'">'+values.map(([key,n])=>
    '<span>'+esc(key)+' <b>'+(n??'—')+'</b><i aria-hidden="true" style="--share:'+
    (n?100*n/peak:0)+'%"></i></span>').join('')+'</div>';
}
function trend(o){
  if(!o)return '<p>No recent local count to verify.</p>';
  const description=o.delta===undefined?'A second comparable date is needed.':
    (o.delta===0?'Unchanged':(o.delta>0?'+':'')+o.delta)+' from '+o.previous+' on '+date(o.first);
  const graph=o.delta===undefined?'':bars('Local adverts one week apart',[
    [date(o.first),o.previous],[date(o.last),o.count]
  ],'mr-week');
  return '<p><b>'+o.count.toLocaleString('en-GB')+'</b> on '+date(o.last)+'</p><small>'+description+'</small>'+graph;
}
function departments(row){
  if(!row)return '<p>No verified department breakdown.</p>';
  const byTeam=Object.entries(row.departments).filter(([,count])=>count>0).sort((a,b)=>b[1]-a[1]);
  return '<p>'+noun(row.openings,'tracked advert')+' · '+date(row.hiring_at)+'</p>'+
    bars('Tracked adverts by department',byTeam.map(([k,n])=>[k==='unknown'?'Unclassified':k,n]),'mr-team');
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
  return quarterChart(q=>mix.counts[q-1]||null,activity.calculated);
}
function quarterChart(count,calculated){
  return '<p>Sample of past adverts · '+date(calculated)+'</p>'+
    bars('Historical adverts by quarter',[4,1,2,3].map(q=>['Q'+q+' '+(q===4?'2025':'2026'),count(q)]),'mr-quarter')+
    '<small>Partial archive. A dash means the sample is missing.</small>';
}

function pastQuarters(data,now){
  const age=now-Date.parse(data?.calculated);
  if(!(age>=0&&age<2*day)||!Array.isArray(data.quarters))return '';
  const periods=new Map();
  for(const period of data.quarters){
    if(!Array.isArray(period))return '';
    const [y,q,n]=period;
    if(![1,2,3,4].includes(q)||y!==(q===4?2025:2026)||periods.has(q)||!Number.isSafeInteger(n)||n<=0)return '';
    periods.set(q,n);
  }
  if(!periods.size)return '';
  return quarterChart(q=>periods.get(q),data.calculated);
}

function sponsorship(data,name){
  const rows=data?.h1b;
  try{
    if(Array.isArray(rows)&&rows.every(r=>r?.employer===name)){
      const history=rows.length?indexHistory({data:rows}):new Map();
      return (rows.length?bars('Regional approvals by financial year',rows.map(r=>['FY'+r.fy,r.approvals]),'mr-visa'):'')+
        historyContent(history,name)+'<small>Past approvals cannot confirm sponsorship for a vacancy.</small>';
    }
  }catch{} // Invalid rows are unavailable, never zero.
  return '<p>Regional approval totals are unavailable.</p>';
}

const art=key=>'<img class="mr-art" alt="" src="/hissy/'+key+'.svg">';
function outlook(name,forecast,now,local){
  if(!validForecast(forecast,now))return '<div class="mr-outlook"><div><h2>'+esc(name)+' · Hiring activity</h2>'+
    '<p>'+(local?'Start with the '+noun(local.count,'local advert')+' seen on '+date(local.last)+'. ':'')+
    'There’s no current quarterly forecast for this employer.</p></div>'+art('rocket')+'</div>';
  const {year,probabilities,as_of}=forecast;
  return '<div class="mr-outlook"><div><small>Experimental · Low confidence · '+date(as_of)+' UTC</small>'+
    '<h2>'+esc(name)+' · Hiring forecast for '+year+'</h2>'+
    '<p>Estimated chance of a surge in local job adverts each quarter. Your own chances of getting hired will vary.</p>'+
    '<div class="mr-odds" role="group" aria-label="Hiring wave probabilities">'+probabilities.map((p,i)=>{
      const n=Math.round(p*100);
      return '<div>Q'+(i+1)+' <span>'+['Jan – Mar','Apr – Jun','Jul – Sep','Oct – Dec'][i]+'</span><strong>'+n+
        '%</strong><i aria-hidden="true" style="--pct:'+n+'%"></i></div>';
    }).join('')+'</div></div>'+art('Hissy-Orb-Maybe')+'</div>';
}

export function comparisonCard(ctx,name,now,observation,brief,forecast){
  const {following,directory,demo,guest}=ctx;
  const data=observation?.employer===name?observation:null;
  const local=localChange(data,name,now,demo);
  const row=Array.isArray(brief)&&brief.length===1&&briefMarkup(brief[0],name,now)?brief[0]:null;
  const employer=normCompany(name);
  const people=guest||!employer?[]:directory.filter(p=>normCompany(p.company)===employer);
  const school=guest?[]:schoolContacts(people,ctx.profile.university);
  const followed=!guest&&following.includes(name);
  const follow='<button type="button" '+(guest?'data-private="follow"':'data-action="save" data-type="company" data-id="company:'+esc(name)+'" aria-pressed="'+followed+'"')+
    ' aria-label="Follow '+esc(name)+'">'+(followed?'Following':'Follow employer')+'</button>';
  const card=(title,icon,body)=>'<section><div class="mr-title"><h3>'+title+'</h3>'+art(icon)+'</div>'+body+'</section>';
  const contacts=guest?'<p>Sign in to see contacts and school connections at '+esc(name)+'.</p><button data-private="network">Sign in to explore people</button>':
    '<p>'+noun(people.length,'contact')+' in your directory'+(ctx.profile.university?' · '+noun(school.length,'school link'):'')+'</p>'+
    action('people',school.length?'Check school connections':'Explore people',name,school.length?'data-id="'+esc(school[0].id)+'"':'');
  return '<div class="mr-buttons">'+follow+action('company','Company Insights',name)+action('jobs',demo?'Sample roles':'View jobs',name)+'</div>'+
    outlook(name,forecast,now,local)+
    card('Local adverts · OC &amp; LA','growth',trend(local)+'<small>Active adverts observed locally. Reposts can affect the count.</small>')+
    card('Seasonal patterns','event-calendar',pastQuarters(data,now)||'<p>No comparable quarterly sample.</p>')+
    card('Across departments','city',departments(row)+'<small>Company-wide listings can cover more locations than the local count.</small>')+
    card('H-1B sponsorship history','credentials',demo?'<p>History is unavailable in the sample.</p>':sponsorship(data,name))+
    card('Company news','write',source(ctx,name,row,now))+
    card('People to ask','coffee',contacts);
}

export function guestRadar(root,employer,signal,onSelect){
  const owner={cancel:{signal},cache:new Map(),selected:[]};
  return radar(root,{guest:true,owner,employer,onSelect,profile:{},directory:[],following:[],snapshot:regionalAtlas({})});
}

async function radar(root,ctx){
  const {owner,demo,following,snapshot}=ctx;
  const rows=demo?null:await query(owner,'radar-directory',signal=>readReport(signal,null));
  if(!root.isConnected||owner?.cancel.signal.aborted)return;
  const names=demo?Object.keys(snapshot.companies):[...(employerDirectory(rows)?.names||[])];
  if(!names.length){
    root.innerHTML='<p role="status">The employer directory is unavailable.</p><button type="button" data-mr-retry>Try again</button> '+action('jobs','Explore Jobs');
    root.querySelector('[data-mr-retry]').onclick=()=>{
      owner?.cache.delete('radar-directory');
      root.innerHTML='<p role="status">Checking employers…</p>';
      radar(root,ctx);
    };
    return;
  }
  const initial=[ctx.employer,owner?.selected[0],demo?'DoorDash':'SpaceX'].find(n=>names.includes(n))||names[0];
  const options=names.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');
  const follows=ctx.guest?'':'<details class="mr-follow"><summary>Followed employers ('+following.length+')</summary><div class="mr-buttons">'+
    (following.length?following.map(name=>names.includes(name)?'<button type="button" data-pick="'+esc(name)+'">'+esc(name)+'</button>':
      '<small>'+esc(name)+' · Outside this directory</small>').join(''):'<p>Follow a company to include it in your daily briefing.</p>')+'</div></details>';
  root.innerHTML='<div class="mr-picker"><div class="mr-company"></div><label>Employer<select>'+options+'</select></label>'+
    '<small>'+(demo?'Archived examples':noun(names.length,'employer'))+'</small>'+follows+'</div><div class="mr-report"></div>';
  if(!ctx.guest)installLogoFallback(root);
  const select=root.querySelector('select'),report=root.querySelector('.mr-report');
  async function load(name){
    if(!names.includes(name))return;
    select.value=name;
    if(owner)owner.selected=[name];
    ctx.onSelect?.(name);
    root.querySelector('.mr-company').innerHTML=companyLogo(name,name==='SpaceX'?'spacex.com':'');
    report.innerHTML='<p role="status">Checking employer evidence…</p>';
    const [totals,release]=await Promise.all([
      query(owner,'totals:'+name,signal=>readTotals(signal,name)),
      query(owner,'brief:'+name,signal=>readReport(signal,name))
    ]);
    if(!report.isConnected||owner?.cancel.signal.aborted||select.value!==name)return;
    const item=release?.length===1&&release[0].employer===name?release[0]:null;
    report.innerHTML=comparisonCard(ctx,name,Date.now(),totals,[item?.report],item?.forecast);
  }
  select.onchange=()=>load(select.value);
  root.querySelectorAll('button[data-pick]').forEach(button=>button.onclick=()=>{
    load(button.dataset.pick);
    select.focus();
  });
  await load(initial);
}

if(typeof customElements!=='undefined'&&!customElements.get('hs-market')){
  customElements.define('hs-market',class extends HTMLElement{
    disconnectedCallback(){this.stopBriefing?.();this.stopBriefing=null;}
    connectedCallback(){
      const ctx=pending.get(this.dataset.render);
      if(!ctx)return;
      pending.delete(this.dataset.render);
      const render=ctx.mode==='home'?home:radar;
      render(this,ctx).catch(()=>{
        this.stopBriefing?.();
        this.stopBriefing=null;
        if(this.isConnected&&!ctx.owner?.cancel.signal.aborted)this.innerHTML='<p>Market research is unavailable. Please try again later.</p>'+action('jobs','Explore jobs');
      });
    }
  });
}
