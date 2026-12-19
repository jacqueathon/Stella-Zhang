// Matching stays in this browser. Only the public-facing employer name goes to the authenticated feed.
import {careerFocuses} from './account/profile.mjs';
const patterns=[
 /marketing|copywrit|communications?|social media|public relations|brand|growth marketing|content strateg\w*|seo|sem|growth|advertising/i,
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
  context={...focusFor(profile||{}),read,cache:new Map()};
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
const periods=['Jan – Mar','Apr – Jun','Jul – Sep','Oct – Dec'];
const style=`<style>
:host{display:block;grid-column:1/-1;min-width:0;container-type:inline-size;font:14px/1.5 system-ui;text-align:left;color:#eaf5f7;white-space:normal}
*{box-sizing:border-box}section{padding:18px;background:linear-gradient(120deg,#102336,#15484d);border-radius:16px;margin:10px 0;overflow-wrap:anywhere}
header,.grid{display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:space-between}small{font-size:11px;letter-spacing:.09em;font-weight:700;color:#ffdc9e}
select{max-width:100%;min-width:0;background:#153446;color:white;border:1px solid #8ab4bc;border-radius:9px;padding:8px;font:inherit}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;align-items:stretch}
article{background:#ffffff0e;border:1px solid #ffffff29;padding:10px;border-radius:12px}
b{font-size:16px}span,em{display:block;color:#cbdee7;font-size:12px;font-style:normal}strong{display:block;color:#94edda;margin:6px 0}
p{margin:9px 0}summary{cursor:pointer;color:#a2eee0}details{margin-top:10px}h3{font:600 17px/1.3 system-ui;margin:10px 0;color:white}
@container(max-width:550px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}section{padding:12px}}
</style>`;
// Only reviewed, out-of-time validated forecasts for this specific function and quarter.
// Neither surviving ads nor archive frequencies are probabilities.
export function rating(f,year){
  if(!f||f.year!==year||f.target!=='new-local-ad'||f.reviewed!==true||f.calibrated!==true||
      !Number.isFinite(f.probability)||f.probability<0||f.probability>1)return 'Unrated';
  const percent=Math.round(f.probability*100);
  return (percent<34?'Low':percent<67?'Medium':'High')+' · '+percent+'%';
}
export function quarterly(history,name,id,year){
  return periods.map((period,i)=>{
    const row=history?.[nameKey(name)]?.[id]?.[i+1];
    const evidence=[['board','still listed'],['archive','in archive']].map(([k,label])=>{
      const group=row?.[k];
      return group?.count?`<em>${group.count} ${label} · ${group.years.map(esc).join(', ')}</em>`:'';
    }).join('');
    const estimate=rating(row?.forecast,year);
    return `<article><b>Q${i+1}</b> <span>${period}</span><strong>${estimate}</strong>${evidence||'<em>Limited history</em>'}</article>`;
  }).join('');
}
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
    let id=ctx.id??-1,source=ctx.source||'Choose your function',live,archive;
    root.innerHTML=style+`<section><header><small>${year} · YOUR HIRING OUTLOOK</small><select aria-label="Professional function"><option value="-1">Choose a function</option>${labels.map((l,i)=>'<option value="'+i+'">'+esc(l)+'</option>').join('')}</select></header><div aria-live="polite"></div></section>`;
    const select=root.querySelector('select');
    select.value=String(id);
    const draw=()=>{
      const rows=live?.titles.filter(([t])=>matchRole(t)===id);
      const total=rows?.reduce((n,x)=>n+x[1],0);
      root.querySelector('div').innerHTML=id<0?'<p>Choose a function to see quarterly hiring patterns for this employer.</p>':
      `<span>${source}</span><h3>Will ${esc(name)} advertise a new role in ${esc(labels[id])}?</h3>
      <div class="grid">${quarterly(archive,name,id,year)}</div>
      ${rows?`<p><b>${total}</b> matching title${total===1?'':'s'} in the local feed · ${esc(String(live.observed).slice(0,10))}</p>${total?'<span>'+rows.slice(0,2).map(x=>esc(x[0])).join(' · ')+'</span>':''}`:''}
      <details><summary>How to read these quarters</summary><p>We need more complete records of new ads and quarters without ads. Missing data does not mean a low chance. Apply when a suitable role appears.</p>
      <p>Title keywords estimate the function. “Still listed” counts ads first published in that quarter and visible on 19 Dec 2026 (2025–26 sample). The archive covers selected internships and graduate roles from 2023 to 19 Dec 2026. Both cover 17 OC and LA cities. Sources can overlap and miss closed ads. Current listings do not predict future openings or your chance of being hired.</p></details>`;
    };
    select.onchange=()=>{id=Number(select.value);source='Your selection';draw()};
    draw();
    history??=fetch('/role-history.json',{credentials:'omit',signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    await Promise.all([history.then(h=>{archive=h;draw()}),current(ctx,name).then(d=>{live=d;draw()})]);
  }
 });
}
