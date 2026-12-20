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
export function hiringActivity(d,name,now=Date.now()){
  const fresh=activityCounts(d.titles);
  if(!fresh.total)return '';
  const a=d.activity;
  const age=now-Date.parse(a?.calculated);
  // Older or mismatched snapshots must never override the live board.
  const daily=a?.employer===name&&age>=0&&age<48*3600000&&
    Date.parse(a.observed)===Date.parse(d.observed)&&
    Object.keys(fresh).every(k=>a[k]===fresh[k]);
  const {matched,total,functions,unknown}=daily?a:fresh;
  const pct=matched/total*100;
  const value=pct>0&&pct<1?'&lt;1':matched<total&&pct>99?'&gt;99':Math.round(pct);
  return `<article class="activity">
    <small>LOCAL JOB ADS · ALL FUNCTIONS</small>
    <strong>${value}%</strong>
    <p>${matched} of ${total} active ads are in job functions with at least two openings each.</p>
    <div class="meter"><i style="width:${pct}%"></i></div>
    <span>${functions} job function${functions===1?'':'s'} with multiple ads · ${unknown} ads unclassified</span>
    <p>Based on job titles. This share measures current advertising, not the chance of a future hire.</p>
    <span>${daily?'Daily analysis':'Live feed'} · ${esc(String(d.observed||'').slice(0,10))}</span>
  </article>`;
}
// The archive is a sample of selected functions. It can suggest a quarter to
// monitor, but cannot establish either a wave or its absence.
function seasonalCard(row,year,q){
  if(!row)return '';
  const header=`<article data-season><b>Q${q}</b> <span>${periods[q-1]}</span>`;
  if(row.kind==='observed'&&[0,1,2].includes(row.hits)){
    return header+`<strong>${['Low','Moderate','High'][row.hits]}</strong>
      <span>Experimental outlook · low confidence</span>
      <details><summary>Why?</summary>We observed a wave in ${row.hits} of the last two fully tracked Q${q} periods
      (${year-2} and ${year-1}). This simple pattern may not repeat.</details></article>`;
  }
  const p=row.periods;
  if(row.kind!=='sample'||!Array.isArray(p)||p.length<1||p.length>2||
      !p.every((r,i)=>Array.isArray(r)&&r.length===4&&r.every(Number.isSafeInteger)&&
        [year-2,year-1].includes(r[0])&&(!i||r[0]>p[i-1][0])&&
        r[2]>0&&r[3]>=0&&r[3]<=r[2]&&r[1]>=r[2]+r[3]))return '';
  const watch=p.length===2&&p[0][2]>=2&&p[1][1]>=10&&p[1][3]>=3;
  return header+`<strong>${watch?'Worth watching':'Unrated'}</strong>
    <span>${watch?'Planning signal · low confidence':'Limited history'}</span>
    <details><summary>Past Q${q} ads</summary>
    ${p.map(([y,n,g])=>`<p>${y} · ${n} sampled ad${n===1?'':'s'} across ${g} function${g===1?'':'s'}.</p>`).join('')}
    ${watch?'The earlier sample spans multiple functions. The later one has at least 10 ads and three functions with two or more each. ':''}
    Partial archive from one source. A seasonal surge is unconfirmed.</details></article>`;
}
export function quarterly(history,name,year,reviewed={},daily=null,now=Date.now()){
  const age=now-Date.parse(daily?.calculated);
  const seasonal=daily?.employer===name&&daily?.seasonal?.year===year&&age>=0&&age<48*3600000
    ?daily.seasonal.quarters:null;
  return periods.map((period,i)=>{
    const forecast=history?.[nameKey(name)]?.[i+1];
    const result=rating(forecast,year,i+1);
    const ai=assessment(reviewed?.[nameKey(name)]?.[i+1],year,i+1);
    if(ai&&result==='Unrated'){
      return `<article data-ai><b>Q${i+1}</b> <span>${period}</span>
        <strong>${ai.direction}</strong><span>AI outlook · ${ai.confidence.toLowerCase()} confidence</span>
        <details><summary>Why?</summary><p>${esc(ai.reason)}</p><p>${esc(ai.evidence)}</p>
        <p>${esc(ai.limitation)}</p><span>Evidence through ${esc(ai.asOf)}</span></details></article>`;
    }
    if(result==='Unrated'){
      const card=seasonalCard(seasonal?.[i+1],year,i+1);
      if(card)return card;
    }
    return `<article><b>Q${i+1}</b> <span>${period}</span><strong>${result}</strong></article>`;
  }).join('');
}
const style=`<style>
:host{display:block;min-width:0;grid-column:1/-1;container-type:inline-size;font:14px/1.48 system-ui;text-align:left;white-space:normal;color:#edf6fb}
*{box-sizing:border-box}section{padding:clamp(14px,4cqw,21px);background:linear-gradient(125deg,#102338,#16474c);border-radius:17px;margin:8px 0 0;overflow-wrap:anywhere}
small{font-size:11px;font-weight:700;letter-spacing:.1em;color:#ffda97}h3{font-size:19px;line-height:1.3;margin:6px 0;color:white}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:13px 0 8px}
article,.plan{background:#ffffff0c;border:1px solid #ffffff24;border-radius:12px;padding:11px}
.activity{margin:12px 0}.activity strong{font-size:28px}.activity p{font-size:13px}
.meter{background:#ffffff24;border-radius:8px;overflow:hidden;margin:9px 0;height:7px}
.meter i{display:block;height:100%;background:#93efdc}
article[data-plan]{border-color:#92ebdc;background:#92ebdc12}
article b{margin-right:5px}span{font-size:12px;color:#d5e5ee}strong{display:block;color:#99edda;font-size:17px;margin-top:4px}
p{margin:6px 0}summary{cursor:pointer;color:#a6f1df}details{margin-top:10px;font-size:13px}
.plan{margin:13px 0}.row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
select{max-width:100%;min-width:0;background:#123345;color:white;font:inherit;border:1px solid #7da0ad;padding:7px;border-radius:8px}
select:focus-visible,summary:focus-visible{outline:2px solid #ffda97;outline-offset:3px}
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
    <div class="breadth"></div>
    <h3>When might ${esc(name)} hire across teams?</h3>
    <span>Chance of a surge in new local listings across several job functions.</span>
    <div class="grid" aria-live="polite">${quarterly(null,name,year)}</div>
    <span class="note">Unrated means there is too little evidence to estimate the chance.</span>
    <details><summary>What counts as a hiring wave?</summary>
    <p>Our working threshold is at least 10 new local ads in a quarter and at least 25% more than the median of the previous four quarters. At least three job functions must each have two or more ads.</p>
    <p>We use titles to estimate functions. Ads can include replacements and reposts. They cannot confirm headcount growth or your chance of an offer.</p></details>
    <div class="plan"><label class="row"><small>PLAN YOUR SEARCH</small><select aria-label="Target opening month"><option value="-1">Pick a month</option>${months.map((m,i)=>'<option value="'+i+'">'+m+' 2027</option>').join('')}</select></label>
    <div class="dates" aria-live="polite"></div></div>
    <label class="row"><b>Current openings</b><select aria-label="Professional function"><option value="-1">Choose a function</option>${labels.map((l,i)=>'<option value="'+i+'">'+esc(l)+'</option>').join('')}</select></label>
    <div class="matches" aria-live="polite"></div>
    <span>Your function filters current listings only. The quarterly outlook covers the whole employer in OC and LA.</span></section>`;
    const [month,role]=root.querySelectorAll('select');
    role.value=String(ctx.id??-1);
    month.value=String(ctx.month??-1);
    const plan=()=>{
      const m=Number(month.value);
      root.querySelectorAll('.grid > article').forEach((a,i)=>a.toggleAttribute('data-plan',i===Math.floor(m/3)));
      root.querySelector('.dates').innerHTML=m<0?'<p>Choose a target month to plan three months ahead.</p>':
        `<div class="track"><b><span>Start preparing</span>${prepDate(m)}</b><i aria-hidden="true"></i><b><span>Target openings</span>${months[m]} 2027</b></div>
        <span>Update your CV, contact alumni and set alerts. This three-month lead is a planning suggestion, not a predicted opening date.</span>`;
    };
    month.onchange=plan;plan();
    const grid=root.querySelector('.grid');
    const load=url=>fetch(url,{credentials:'omit',signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    history??=Promise.all([load('/company-waves.json'),load('/company-ai-outlook.json')]);
    let live;
    const display=([h,ai])=>{
      grid.innerHTML=quarterly(h,name,year,ai,live?.activity);
      const note=root.querySelector('.note');
      const notes=[];
      if(grid.querySelector('[data-ai]'))notes.push('AI outlooks are preliminary judgements reviewed by a person.');
      if(grid.querySelector('[data-season]'))notes.push('Experimental labels are planning suggestions. Past ads cannot confirm future hiring.');
      if(grid.textContent.includes('Unrated'))notes.push('Unrated means too little evidence to estimate a surge.');
      note.textContent=notes.join(' ');
      note.hidden=!notes.length;
      plan();
    };
    const initial=history.then(display);
    const matches=()=>{
      const id=Number(role.value);
      const rows=live?.titles.filter(([t])=>matchRole(t)===id);
      const total=rows?.reduce((n,x)=>n+x[1],0);
      root.querySelector('.matches').innerHTML=id<0?'<p>Select a function to check the local feed.</p>':rows?
        `<p><b>${total}</b> matching title${total===1?'':'s'} · ${esc(String(live.observed).slice(0,10))}</p>${total?'<p><span>'+rows.slice(0,2).map(x=>esc(x[0])).join(' · ')+'</span></p>':''}`:
        '<p>Local title counts unavailable.</p>';
    };
    role.onchange=matches;
    await Promise.all([initial,current(ctx,name).then(async d=>{
      live=d;
      if(d){
        root.querySelector('.breadth').innerHTML=hiringActivity(d,name);
        if(d.activity)display(await history);
      }
      matches();
    })]);
  }
 });
}
