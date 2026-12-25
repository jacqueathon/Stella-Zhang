// Matching stays in this browser. Only the public-facing employer name goes to the authenticated feed.
import {careerFocuses} from './account/profile.mjs';
const patterns=[
 /marketing|copywrit\w*|communications?|social media|public relations|brand|growth marketing|content strateg\w*|seo|sem|growth|advertising/i,
 /data|analytics|business intelligence|business analyst|statistics|machine learning|insights|bi analyst/i,
 /financ\w*|fp&a|investment|banking|treasury|credit|equity|portfolio|underwriting/i,
 /accounting|accountant|audit\w*|tax|bookkeep\w*|controller|payroll/i,
 /architectural|architecture|construction|civil engineer|estimator/i,
 /media|film|animation|entertainment|producer|video|editor/i,
 /biology|biotech\w*|life science\w*|biologist|biomedical|pharma\w*|laboratory/i,
 /consult\w*|strategy|strategic planning/i,
 /cyber\w*|information security|security engineer|infosec/i,
 /design\w*|user experience|ux|ui/i,
 /education|teach\w*|tutor|instructor/i,
 /engineer\w*|manufactur\w*|mechanical|electrical|avionics|hardware|industrial/i,
 /environment\w*|sustainability|climate|ecology/i,
 /government|public policy|public affairs|policy analyst/i,
 /healthcare|clinical|nurse|nursing|medical|physician|patient/i,
 /human resources|hr|recruit\w*|talent|people operations|benefits|hrbp/i,
 /law|legal|compliance|attorney|counsel|paralegal/i,
 /nonprofit|social work\w*|social services|community engagement/i,
 /operations|supply chain|procurement|logistics|warehouse|buyer|inventory|sourcing/i,
 /product manager|product management|product owner|product lead/i,
 /research\w*|academ\w*|professor|scientist/i,
 /sales|partnership\w*|business development|account executive|customer success/i,
 /software|developer|programmer|devops|cloud|information technology|it|network engineer|systems administrator|full[ -]stack|embedded linux/i,
 /electrician|weld\w*|technician|plumber|machinist|mechanic|carpenter/i
].map(p=>new RegExp('\\b(?:'+p.source+')\\b','i'));
const labels=careerFocuses.slice(0,-1);
const priority=[19,8,1,22,15,7,0,3,2,21,4,9,14,13,12,5,6,10,16,17,18,20,23,11];
export function matchRole(text){
  const s=String(text||'').replace(/[-‐–]/g,' ');
  if(/\b(product marketing|marketing communications|brand marketing)\b/i.test(s))return 0;
  if(/\b(financial|finance|investment|credit) analyst\b/i.test(s))return 2;
  if(/\b(data|analytics) (analyst|scientist|engineer)\b/i.test(s))return 1;
  const technical=/\b(engineer\w*|hardware|software|rf|satellite|network|manufacturing|secure|sourcing|buyer|systems|technician|radios?|electrical|industrial|supply chain|test|avionics|quality)\b/i.test(s);
  return priority.find(i=>{
    if(i===0&&technical&&!/\bmarketing\b/i.test(s))return false;
    if(i===22&&/\bit\b/.test(s)&&!patterns[i].test(s.replace(/\bit\b/g,'')))return false;
    return patterns[i].test(s);
  })??-1;
}
export function focusFor(p={}){
  for(const [source,value] of [['Target role',p.roles],['Career focus',p.focus],['Experience',p.experience],['Career goal',p.goal],['Profile skills',p.skills]]){
    const id=labels.includes(value)?labels.indexOf(value):matchRole(value);
    if(id>=0)return {id,source};
  }
  return {id:-1,source:'Choose your function'};
}
let context={};
export function configureOutlook(profile,read){
  context={...focusFor(profile||{}),month:targetMonth(profile),read,cache:new Map()};
}
const norm=name=>String(name).trim().toLowerCase();
const aliases={anduril:'anduril industries','rocket lab usa':'rocket lab'};
function nameKey(name){return Object.hasOwn(aliases,norm(name))?aliases[norm(name)]:norm(name)}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
export function rolePanel(name){
  return name?'<hs-role-outlook employer="'+esc(name)+'"></hs-role-outlook>':'';
}
// Share the existing per-account title cache between the timeline and dossier.
export function timelineListings(name){return current(context,name)}
async function current(ctx,name){
  if(!ctx.read)return null;
  const cached=ctx.cache.get(name);
  if(cached&&Date.now()-cached.time<300000)return cached.promise;
  const promise=Promise.resolve().then(()=>ctx.read(name)).then(({data,error})=>
    !error&&Array.isArray(data?.titles)&&data.titles.length&&data.titles.every(x=>Array.isArray(x)&&typeof x[0]==='string'&&Number.isSafeInteger(x[1])&&x[1]>0)?data:null
  ).catch(()=>null);
  ctx.cache.set(name,{time:Date.now(),promise});
  return promise;
}
const months='January February March April May June July August September October November December'.split(' ');
const periods=['Jan – Mar','Apr – Jun','Jul – Sep','Oct – Dec'];
const target='local-wave-v1';
export function targetMonth(p){
  if(/^2027-(0[1-9]|1[0-2])$/.test(p?.availability))return Number(p.availability.slice(5))-1;
  if(/^2027-(0[1-9]|1[01])$/.test(p?.graduation))return Number(p.graduation.slice(5));
  if(p?.graduation==='2026-12')return 0;
  return -1;
}
export function prepDate(month,year=2027){
  return months[(month+9)%12]+' '+(month<3?year-1:year);
}
// Reject all single-vacancy, function-specific and early-career proxy forecasts.
export function rating(f,year,q){
  if(!f||f.year!==year||f.quarter!==q||f.target!==target||f.reviewed!==true||f.calibrated!==true||
      !Number.isFinite(f.probability)||f.probability<0||f.probability>1)return 'Unrated';
  const n=Math.round(f.probability*100);
  return (n<34?'Low':n<67?'Medium':'High')+' · '+n+'%';
}
// Private drafts never reach the browser. Only curated records with explicit evidence
// and human sign-off are accepted, separately from calibrated probabilities.
export function assessment(f,year,q){
  if(!f||f.year!==year||f.quarter!==q||f.target!==target||f.reviewed!==true||
     f.method!=='three-local-models-v1'||f.probability!=null||
     !['High','Moderate','Low'].includes(f.direction)||!['Low','Moderate'].includes(f.confidence)||
     ![f.reason,f.limitation,f.evidence].every(s=>typeof s==='string'&&s.trim().length>=4&&s.length<=300&&!/%|percent|https?:/i.test(s))||
     !/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(f.asOf)||!Number.isFinite(Date.parse(f.asOf)))return null;
  return f;
}
export function activityCounts(titles){
  const counts=new Map();
  let total=0;
  for(const [title,n] of titles){
    total+=n;
    const id=matchRole(title);
    counts.set(id,(counts.get(id)||0)+n);
  }
  const multi=[...counts].filter(([id,n])=>id>=0&&n>=2);
  return {total,matched:multi.reduce((sum,[,n])=>sum+n,0),
    functions:multi.length,unknown:counts.get(-1)||0};
}
export function breadth(titles){return activityCounts(titles).functions}
export function actionCard(d,name,id){
  const titles=d?.titles||[];
  const field=labels[id];
  const rows=titles.filter(([t])=>matchRole(t)===id);
  const total=rows.reduce((sum,[,n])=>sum+n,0);
  const heading=!field?'Choose your field':!d?'Check the employer’s careers page':
    total?'Review '+total+' matching ad'+(total===1?'':'s'):'Ask about the next opening';
  const tip=!field?'Select a function to see relevant job titles and a suggested next step.':
    !d?'Local listings are unavailable. Check openings directly before reaching out.':
    total?'Start with '+rows[0][0].trim()+'. Pick one requirement and add a concrete example to your CV.':
    'No '+field+' titles matched here. Ask someone on the team what to prepare before roles open.';
  const note=total
    ?`Hi, I’m considering the ${rows[0][0].trim()} role at ${name}. What would you look for in a strong application, and is there a project I could highlight?`
    :`Hi, I’m interested in ${field||'career'} opportunities at ${name} in Orange County or Los Angeles. Which skills would you recommend I build, and when should I check back for openings?`;
  return `<strong>${esc(heading)}</strong><p>${esc(tip)}</p>
    ${field?`<details><summary>Draft a networking message</summary>
    <textarea rows="5" aria-label="Edit networking message">${esc(note)}</textarea>
    <button type="button">Copy message</button> <span role="status"></span></details>`:''}
    ${rows.length>1?`<details><summary>Other matching titles</summary>${rows.slice(1,6).map(([t])=>'<p>'+esc(t)+'</p>').join('')}</details>`:''}
    ${d?`<span class="stamp">OC &amp; LA · Title matches · ${esc(String(d.observed||'').slice(0,10))}</span>`:''}`;
}

// Frozen regional reference for the 2027 planner. No individual ad data.
// The four most recent completed quarters at the December 2026 release.
const reference=[47,110,140,26];
export function timing(seasonal){
  const counts=periods.map((_,i)=>{
    const row=seasonal?.[i+1];
    if(row?.kind!=='sample'||!validPeriods(row.periods,2027))return 0;
    return row.periods.find(([y])=>y===(i===3?2025:2026))?.[1]||0;
  });
  const total=counts.reduce((a,b)=>a+b,0);
  // Twenty regional equivalents prevent a single sampled advert dominating the plan.
  const raw=counts.map((n,i)=>100*(n+20*reference[i]/323)/(total+20));
  const shares=raw.map(Math.floor);
  const order=raw.map((n,i)=>i).sort((a,b)=>(raw[b]-shares[b])-(raw[a]-shares[a]));
  for(const i of order.slice(0,100-shares.reduce((a,b)=>a+b,0)))shares[i]++;
  return {shares,total,counts};
}

function validPeriods(p,year){
  return Array.isArray(p)&&p.length>=1&&p.length<=2&&
    p.every((r,i)=>Array.isArray(r)&&r.length===4&&r.every(Number.isSafeInteger)&&
      [year-2,year-1].includes(r[0])&&(!i||r[0]>p[i-1][0])&&
      r[2]>0&&r[3]>=0&&r[3]<=r[2]&&r[1]>=r[2]+r[3]&&r[1]<=1000000);
}
// The archive is a sample of selected functions. It can suggest a quarter to
// monitor, but cannot establish either a wave or its absence.
function seasonalCard(row,year,q,share){
  if(!row)return '';
  const header=`<article data-season><b>Q${q}</b> <span>${periods[q-1]}</span>${share}`;
  if(row.kind==='observed'&&[0,1,2].includes(row.hits)){
    return header+`<strong>${['Low','Moderate','High'][row.hits]}</strong>
      <span>Experimental outlook · low confidence</span>
      <details><summary>Why?</summary>We observed a wave in ${row.hits} of the last two fully tracked Q${q} periods
      (${year-2} and ${year-1}). This simple pattern may not repeat.</details></article>`;
  }
  const p=row.periods;
  if(row.kind!=='sample'||!validPeriods(p,year))return '';
  const watch=p.length===2&&p[0][2]>=2&&p[1][1]>=10&&p[1][3]>=3;
  return header+`${watch?'<strong>Worth watching</strong>':''}
    <span>${watch?'Planning signal · low confidence':'Limited history'}</span>
    <details><summary>Past Q${q} ads</summary>
    ${p.map(([y,n,g])=>`<p>${y} · ${n} sampled ad${n===1?'':'s'} across ${g} function${g===1?'':'s'}.</p>`).join('')}
    ${watch?'The earlier sample spans multiple functions. The later one has at least 10 ads and three functions with two or more each. ':''}
    Partial archive from one source. A seasonal surge is unconfirmed.</details></article>`;
}
function freshSeasons(daily,name,year,now){
  const age=now-Date.parse(daily?.calculated);
  return daily?.employer===name&&daily?.seasonal?.year===year&&age>=0&&age<48*3600000
    ?daily.seasonal.quarters:null;
}
export function quarterly(history,name,year,reviewed={},daily=null,now=Date.now()){
  const seasonal=freshSeasons(daily,name,year,now);
  const plan=timing(seasonal);
  return periods.map((period,i)=>{
    const forecast=history?.[nameKey(name)]?.[i+1];
    const result=rating(forecast,year,i+1);
    const ai=assessment(reviewed?.[nameKey(name)]?.[i+1],year,i+1);
    const share=year===2027?`<strong class="pct">${plan.shares[i]}%</strong>
      <div class="meter"><i style="width:${plan.shares[i]}%"></i></div>
      <span>${plan.total?'Blended plan':'Regional plan'}</span>`:'';
    if(ai&&result==='Unrated'){
      return `<article data-ai><b>Q${i+1}</b> <span>${period}</span>${share}
        <strong>${ai.direction}</strong><span>AI outlook · ${ai.confidence.toLowerCase()} confidence</span>
        <details><summary>Why?</summary><p>${esc(ai.reason)}</p><p>${esc(ai.evidence)}</p>
        <p>${esc(ai.limitation)}</p><span>Evidence through ${esc(ai.asOf)}</span></details></article>`;
    }
    if(result==='Unrated'){
      const card=seasonalCard(seasonal?.[i+1],year,i+1,share);
      if(card)return card;
    }
    return `<article><b>Q${i+1}</b> <span>${period}</span>${share}${result==='Unrated'&&share?'':'<strong>Wave odds · '+result+'</strong>'}</article>`;
  }).join('');
}
const style=`<style>
:host{display:block;min-width:0;grid-column:1/-1;container-type:inline-size;font:14px/1.48 system-ui;text-align:left;white-space:normal;color:#edf6fb}
*{box-sizing:border-box}section{padding:clamp(14px,4cqw,21px);background:linear-gradient(125deg,#102338,#16474c);border-radius:17px;margin:8px 0 0;overflow-wrap:anywhere}
small{font-size:11px;font-weight:700;letter-spacing:.1em;color:#ffda97}h3{font-size:19px;line-height:1.3;margin:6px 0;color:white}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:13px 0 8px}
article,.plan{background:#ffffff0c;border:1px solid #ffffff24;border-radius:12px;padding:11px}
.activity{margin:12px 0}.activity strong{font-size:19px}.stamp{display:block;margin-top:9px}
textarea{display:block;width:100%;background:#0d2838;color:white;border:1px solid #829cae;border-radius:8px;font:inherit;padding:8px;margin:8px 0;resize:vertical}
button{font:inherit;font-weight:650;background:#a3f4e1;color:#0a3138;border:none;border-radius:7px;padding:8px 12px;cursor:pointer}
.pct{font-size:25px;line-height:1.2}.grid article>span+span{display:block}
.activity .row{margin-bottom:10px}.activity select{max-width:60%}
.activity p{font-size:13px}
.meter{background:#ffffff24;border-radius:8px;overflow:hidden;margin:9px 0;height:7px}
.meter i{display:block;height:100%;background:#93efdc}
article[data-plan]{border-color:#92ebdc;background:#92ebdc12}
article b{margin-right:5px}span{font-size:12px;color:#d5e5ee}strong{display:block;color:#99edda;font-size:17px;margin-top:4px}
p{margin:6px 0}summary{cursor:pointer;color:#a6f1df}details{margin-top:10px;font-size:13px}
.plan{margin:13px 0}.row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
select{max-width:100%;min-width:0;background:#123345;color:white;font:inherit;border:1px solid #7da0ad;padding:7px;border-radius:8px}
textarea:focus-visible,button:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid #ffda97;outline-offset:3px}
.track{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:12px 0}
.track b{max-width:44%}.track i{height:1px;flex:1;background:#92ebdc;position:relative}.track i:after{content:"";width:6px;height:6px;border:solid #92ebdc;border-width:1px 1px 0 0;position:absolute;right:0;top:-3px;transform:rotate(45deg)}
.track span{display:block;font-weight:400}
@container(min-width:720px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@container(max-width:330px){article{padding:8px}article span{display:block}strong{font-size:15px}}
</style>`;
let history;
if(typeof customElements!=='undefined'&&!customElements.get('hs-role-outlook')){
 customElements.define('hs-role-outlook',class extends HTMLElement{
  connectedCallback(){
    if(this.shadowRoot)return;
    const panel=this.closest('details');
    if(!panel||panel.open)this.start();
    else panel.addEventListener('toggle',()=>{if(panel.open&&!this.shadowRoot)this.start()});
  }
  async start(){
    const ctx=context,name=this.getAttribute('employer');
    const root=this.attachShadow({mode:'open'});
    const year=2027;
    root.innerHTML=style+`<section><small>${year} · COMPANY HIRING OUTLOOK</small>
    <article class="activity"><label class="row"><small>YOUR NEXT STEP</small><select aria-label="Professional function"><option value="-1">Choose a function</option>${labels.map((l,i)=>'<option value="'+i+'">'+esc(l)+'</option>').join('')}</select></label>
    <div class="matches" aria-live="polite">Checking local openings…</div></article>
    <h3>Your suggested search effort by quarter</h3>
    <span class="basis"></span>
    <div class="grid" aria-live="polite"></div>
    <span class="note"></span>
    <details><summary>How are these percentages calculated?</summary>
    <p>These split your search effort across 2027. The regional reference uses 323 sampled professional ads from 33 employers in OC and LA, October 2025 to September 2026. We group them by calendar quarter.</p>
    <p>Where available, we add this employer’s sampled counts to the regional mix weighted like 20 ads. This planning rule limits the effect of a small sample. Missing ads can reflect gaps in collection. Recent postings may be overrepresented.</p>
    <p class="sample"></p></details>
    <details><summary>What counts as a hiring wave?</summary>
    <p>Our working threshold is at least 10 new local ads in a quarter and at least 25% more than the median of the previous four quarters. At least three job functions must each have two or more ads.</p>
    <p>We use titles to estimate functions. Ads can include replacements and reposts. They cannot confirm headcount growth or your chance of an offer.</p></details>
    <div class="plan"><label class="row"><small>PLAN YOUR SEARCH</small><select aria-label="Target opening month"><option value="-1">Pick a month</option>${months.map((m,i)=>'<option value="'+i+'">'+m+' 2027</option>').join('')}</select></label>
    <div class="dates" aria-live="polite"></div></div>
    </section>`;
    const [role,month]=root.querySelectorAll('select');
    role.value=String(ctx.id??-1);
    month.value=String(ctx.month??-1);
    const updateMonth=()=>{
      const m=Number(month.value);
      root.querySelectorAll('.grid > article').forEach((a,i)=>a.toggleAttribute('data-plan',i===Math.floor(m/3)));
      root.querySelector('.dates').innerHTML=m<0?'<p>Choose a target month to plan three months ahead.</p>':
        `<div class="track"><b><span>Start preparing</span>${prepDate(m)}</b><i aria-hidden="true"></i><b><span>Target openings</span>${months[m]} 2027</b></div>
        <span>Update your CV, contact alumni and set alerts. This three-month lead is a planning suggestion, not a predicted opening date.</span>`;
    };
    month.onchange=updateMonth;updateMonth();
    const grid=root.querySelector('.grid');
    const load=url=>fetch(url,{credentials:'omit',signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    history??=Promise.all([load('/company-waves.json'),load('/company-ai-outlook.json')]);
    let live;
    const display=([h,ai])=>{
      grid.innerHTML=quarterly(h,name,year,ai,live?.activity);
      const note=root.querySelector('.note');
      const mix=timing(freshSeasons(live?.activity,name,year,Date.now()));
      root.querySelector('.basis').textContent=mix.total?
        name+' · '+mix.total+' sampled ad'+(mix.total===1?'':'s')+' blended with the regional pattern.':
        'Regional pattern only. No usable company sample for '+name+'.';
      root.querySelector('.sample').textContent=mix.total?'Company sample by quarter (Q1 to Q4) · '+mix.counts.join(' / '):'Regional sample by quarter (Q1 to Q4) · '+reference.join(' / ');
      const notes=['Use these shares to plan when to check openings across teams. These are planning shares, not hiring probabilities.'];
      if(grid.querySelector('[data-ai]'))notes.push('AI outlooks are preliminary judgements reviewed by a person.');
      if(grid.querySelector('[data-season]'))notes.push('Experimental labels are planning suggestions. Past ads cannot confirm future hiring.');

      note.textContent=notes.join(' ');
      note.hidden=!notes.length;
      updateMonth();
    };
    const box=root.querySelector('.matches');
    const matches=()=>{
      box.innerHTML=actionCard(live,name,Number(role.value));
      const copy=box.querySelector('button');
      if(copy)copy.onclick=async()=>{
        const message=box.querySelector('textarea'),status=box.querySelector('[role=status]');
        try{
          await navigator.clipboard.writeText(message.value);
          status.textContent='Copied';
        }catch{
          message.select();
          status.textContent='Selected. Copy with Ctrl+C or ⌘C.';
        }
      };
    };
    role.onchange=matches;
    let latest=[];
    display(latest);
    const initial=history.then(data=>{latest=data;display(data)});
    await Promise.all([initial,current(ctx,name).then(d=>{
      live=d;
      if(!box.querySelector('textarea')||!box.querySelector('details[open]'))matches();
      display(latest);
    })]);
  }
 });
}
