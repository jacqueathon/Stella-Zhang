// Inline context only. Never send a job, profile or employer name to a model.
const boards=['Anduril Industries','Applied Intuition','FieldAI','LA28','CIM Group','Figma','Roku','Rocket Lab','MediaAlpha','SpaceX'];
const key=s=>String(s||'').toLowerCase().replace(/\b(incorporated|inc|llc|corporation|corp|lp)\b/g,'').replace(/[^a-z0-9]/g,'');
const aliases={andurilindustries:'anduril',spaceexplorationtechnologies:'spacex',la28careers:'la28',rocketlabusa:'rocketlab'};
const canonical=s=>aliases[key(s)]||key(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
export function dossier(company){
  return company?'<hs-dossier employer="'+esc(company)+'"></hs-dossier>':'';
}
const pendingLabel='Job Details &amp; Hiring Patterns (Coming Soon)';
export function dossierLabel(company){
  return '<hs-dossier-label employer="'+esc(company)+'">'+pendingLabel+'</hs-dossier-label>';
}
export function analysisFor(history,employer){
  const name=Object.keys(history?.companies||{}).find(k=>canonical(k)===canonical(employer));
  const c=history?.companies?.[name];
  if(!c||typeof c.assessment!=='string'||!c.assessment.trim()||
     typeof c.action!=='string'||!c.action.trim()||!Number.isFinite(Date.parse(c.asOf))||
     !Array.isArray(c.evidence)||!Array.isArray(history.evidence))return null;
  const records=c.evidence.map(k=>history.evidence.find(e=>e?.id===k))
    .filter(r=>typeof r?.fact==='string'&&r.fact.trim()&&/^https?:\/\//i.test(r.url||''));
  return records.length?{c,records:records.slice(0,3)}:null;
}
const requests=new Map();
function read(url){
  const entry=requests.get(url);
  if(entry && Date.now()-entry.time<300000)return entry.task;
  const task=fetch(url,{credentials:'omit',signal:AbortSignal.timeout(12000)})
    .then(r=>{if(!r.ok)throw Error();return r.json()})
    .catch(()=>null);
  requests.set(url,{time:Date.now(),task});
  return task;
}
// A relative measure of current ad volume, never a modelled hiring probability.
export function activityScore(feeds,index,now=Date.now()){
  if(!Array.isArray(feeds)||feeds.length!==boards.length||!feeds[index])return null;
  for(const f of feeds){
    const age=now-Date.parse(f?.at);
    if(!Number.isFinite(age)||age< -300000||age>86400000||
       !Number.isInteger(f?.count)||f.count<0||!Array.isArray(f.rows)||f.rows.length>f.count)return null;
  }
  const count=feeds[index].count;
  const lower=feeds.filter(f=>f.count<count).length;
  const score=Math.round(100*lower/(feeds.length-1));
  return {lower,score,band:score<34?'Low':score<67?'Medium':'High'};
}
const quarters=`<div class="forecast">
  <b>2027 hiring outlook</b><span>Q1 – Q4 · Unrated</span>
  <details><summary>Why are quarterly odds unavailable?</summary>
  <p>We need a longer record of new local openings, including quarters with none. Missing history does not mean a low chance. Apply when you see a suitable vacancy.</p></details>
</div>`;
function signal(result){
  if(!result)return '<aside><small>LOCAL JOB ACTIVITY</small><p>Unrated · No complete, recent comparison available.</p></aside>';
  const {score,lower,band}=result;
  return `<div class="signal"><small>LOCAL JOB ACTIVITY · ALL ROLES</small>
    <div class="score"><strong>${band}</strong><b>${score} / 100</b></div>
    <div class="track" aria-hidden="true"><i style="left:${score}%"></i></div>
    <div class="scale"><span>Low</span><span>Medium</span><span>High</span></div>
    <p>More local ads than ${lower} of 9 other employers.</p>
    <footer>A ranking of listing volume, not a percentage chance of getting hired.</footer>
    <details><summary>How is this scored?</summary><p>We count how many other tracked boards have fewer ads in our 17 OC and LA cities, divide by nine and multiply by 100. Ties do not count. Low is 0–33, medium 34–66 and high 67–100. Large employers often rank higher.</p></details>
  </div>`;
}
const archive={anduril:[7,10,15,42],experian:[null,null,2,1]};
function historyCard(name){
  const counts=archive[canonical(name)];
  if(!Array.isArray(counts))return '';
  return `<aside><small>EARLY CAREERS · OC &amp; LA</small>
    <p><b>${counts.reduce((a,b)=>a+(b||0),0)} archived listings</b> for internships and graduate roles</p>
    ${counts.map((n,i)=>`<div class="year"><span>${2023+i}</span>${n?`<meter min="0" max="${Math.max(...counts)}" value="${n}" aria-label="Archived listings for ${2023+i}"></meter><b>${n}</b>`:'<span>Unknown</span>'}</div>`).join('')}
    <footer>SimplifyJobs archive sample through 19 Dec 2026 across 17 cities. Coverage varies by year. These counts cannot establish hiring growth.</footer></aside>`;
}
let trendRequest,expires=0;
async function trends(){
  if(Date.now()<expires)return trendRequest;
  expires=Date.now()+300000;
  trendRequest=(async()=>{
    const {projectUrl,publicKey}=await import('./account/config.mjs');
    if(!projectUrl||!publicKey)return [];
    const response=await fetch(projectUrl+'/rest/v1/rpc/atlas_listing_trends_v53',{
      method:'POST',credentials:'omit',headers:{apikey:publicKey,'Content-Type':'application/json'},
      body:'{}',signal:AbortSignal.timeout(9000)
    });
    return response.ok?response.json():[];
  })().catch(()=>[]);
  return trendRequest;
}
export function movement(rows,name){
  if(!Array.isArray(rows))return '';
  const matches=rows.filter(r=>r&&canonical(r.employer)===canonical(name)&&
    [7,30].includes(r.days)&&[r.new_ids,r.disappeared,r.analyst_ids,r.comparisons].every(n=>Number.isSafeInteger(n)&&n>=0)&&
    r.comparisons>0&&Number.isSafeInteger(r.net)&&Date.parse(r.since)<Date.parse(r.as_of))
    .sort((a,b)=>a.days-b.days);
  const date=s=>new Date(s).toLocaleDateString('en-GB',{timeZone:'America/Los_Angeles',day:'numeric',month:'short',year:'numeric'});
  return matches.map((r,i)=>{
    const shared=matches.length===2&&matches[0].since===matches[1].since&&!matches.some(x=>x.covered);
    if(i&&shared)return '';
    const prior=r.prior_new_ids;
    const trend=r.covered===true&&Number.isSafeInteger(prior)&&prior>=0?
      `New listings are ${r.new_ids===prior?'steady':r.new_ids>prior?'up':'down'} compared with ${prior} in the previous ${r.days} days.`:'';
    return `<aside><small>LOCAL LISTINGS · ${shared?'7 &amp; 30 DAYS':r.days+' DAYS'}${r.covered===true?'':' · PARTIAL'}</small>
      <p>${date(r.since)} to ${date(r.as_of)} · ${r.comparisons} scan comparisons</p>
      <div class="grid"><div class="box"><strong>${r.new_ids}</strong>First seen</div><div class="box"><strong>${r.disappeared}</strong>Disappeared</div><div class="box"><strong>${r.net>0?'+':''}${r.net}</strong>Net change</div></div>
      <p>${r.analyst_ids} newly seen with “analyst” in the title. ${trend}</p>
      <footer>Returning ads affect net change. A removed ad does not confirm a hire.</footer></aside>`;
  }).join('');
}
const css=`<style>
:host([hidden]){display:none}:host{display:block;min-width:0;grid-column:1/-1;container-type:inline-size;font:15px/1.5 system-ui,sans-serif;text-align:left;white-space:normal;color:#e8f1f8}
*{box-sizing:border-box}section{margin:14px 0;background:radial-gradient(ellipse at 100% 0,#214e53,transparent 70%),#102236;border-radius:18px;padding:clamp(14px,3cqw,24px);overflow-wrap:anywhere}
small{color:#ffda97;letter-spacing:.11em;font-size:11px;font-weight:700}
h3{font-size:22px;line-height:1.25;margin:5px 0 12px;color:white}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.box,aside{border:1px solid #ffffff24;background:#ffffff0d;border-radius:12px;padding:12px}
strong{color:#92ebdc;font-size:25px;display:block}.box{font-size:13px}aside{margin-top:10px}
p{margin:6px 0}footer{font-size:12px;color:#cadaeb;margin-top:9px}
summary{cursor:pointer;color:#a8f2dd;padding:10px 0}details{margin-top:6px}
.year{display:grid;grid-template-columns:44px 1fr auto;align-items:center;gap:8px;font-size:13px}meter{display:block;width:100%;height:13px;accent-color:#78e0ce}
@container(max-width:410px){.grid{grid-template-columns:1fr}.box{display:flex;align-items:center;gap:10px;padding:6px 12px}strong{font-size:20px}}
.signal,.forecast{padding:14px;margin:12px 0;background:#ffffff0d;border:1px solid #ffffff24;border-radius:14px}
.score,.scale,.forecast{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}
.score b{font-size:21px}.track{height:7px;border-radius:9px;position:relative;margin:10px 6px;background:linear-gradient(90deg,#ffa38b 33%,transparent 33% 34%,#ffda97 34% 66%,transparent 66% 67%,#62d9b7 67%)}
.track i{position:absolute;top:50%;width:13px;height:13px;background:white;border:3px solid #102236;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 2px #fff}
.scale{color:#d9e6f2;font-size:12px}.forecast span{font-size:13px;color:#ffda97}.forecast details{width:100%;margin:0}.forecast summary{font-size:13px;padding:3px 0}
</style>`;
const early=/\b(intern(ship)?|junior|entry.level|new grad(uate)?|early career|analyst i)\b/i;
function counts(data,saved){
  if(!Array.isArray(data?.rows)||!Number.isInteger(data.count)||typeof data.at!=='string')return '';
  const n=data.rows.length, juniors=data.rows.filter(r=>early.test(r[0])).length;
  const cities=new Map();
  for(const [,city] of data.rows)cities.set(city,(cities.get(city)||0)+1);
  const bars=[...cities].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([city,k])=>
    '<p>'+esc(city)+' · '+k+'</p><meter aria-label="'+esc(city)+' listings" value="'+k+'" max="'+n+'"></meter>').join('');
  return `<div class="grid"><div class="box"><strong>${data.count.toLocaleString('en-US')}</strong>Local listings</div><div class="box"><strong>${n}</strong>Analyst titles</div><div class="box"><strong>${juniors}</strong>Early career analyst titles</div></div>
  <footer>${saved?'Saved snapshot · live check unavailable':'Job board checked'} · ${esc(data.at.slice(0,10))} · 17 selected OC and LA cities</footer>
  <details><summary>Where are the analyst roles?</summary>${bars||'No analyst titles in this snapshot.'}
  <footer>Up to three cities. One city per listing. Early career is based on title wording. These are ads across the employer, not confirmed hires or a forecast.</footer></details>`;
}
if(typeof customElements!=='undefined'&&!customElements.get('hs-dossier-label')){
  customElements.define('hs-dossier-label',class extends HTMLElement{
    async connectedCallback(){
      const info=analysisFor(await read('/atlas-data.json'),this.getAttribute('employer'));
      this.innerHTML=info?'<span class="atlas-tag">Atlas.ai</span> Job Details &amp; Hiring Patterns':pendingLabel;
    }
  });
}
if(typeof customElements!=='undefined'&&!customElements.get('hs-dossier')){
  customElements.define('hs-dossier',class extends HTMLElement{
    connectedCallback(){
      if(this.shadowRoot)return;
      this.attachShadow({mode:'open'});
      this.hidden=true;
      const panel=this.closest('details');
      if(panel&&!panel.open){
        const start=()=>{if(panel.open){panel.removeEventListener('toggle',start);this.render()}};
        panel.addEventListener('toggle',start);
      }else this.render();
    }
    async render(){
      const employer=this.getAttribute('employer'),id=canonical(employer);
      const index=boards.findIndex(b=>canonical(b)===id);
      let outlook=index<0?signal(null)+quarters:'<div class="activity-pending" role="status">Checking local job activity…</div>';
      const draw=body=>{this.shadowRoot.innerHTML=css+'<section aria-label="Company dossier"><small>ATLAS.AI　 /　 COMPANY DOSSIER</small><h3>'+esc(employer)+'</h3>'+outlook+'<div class="movement"></div>'+historyCard(employer)+body+'</section>'};

      const info=analysisFor(await read('/atlas-data.json'),employer);
      if(!info)return;
      const {c,records}=info;
      this.hidden=false;
      const peers=index<0?null:Promise.all(boards.map((_,i)=>read('/atlas/api/boards?id='+i)));
      let research='';
      {
        research=`<aside><small>ARCHIVED RESEARCH · ${esc(c.asOf)}</small><p>${esc(c.assessment)}</p>
        <b>What to ask</b><p>${esc(c.action)}</p><footer>Earlier research may describe a different role. Check the requirements above.</footer></aside>
        ${records.length?'<details><summary>Read the evidence here</summary>'+records.map(r=>'<aside>'+esc(r.fact)+'<footer>'+esc(r.published||r.observed)+' · '+esc(r.limitation)+'</footer></aside>').join('')+'</details>':''}`;
      }
      const update=async()=>{
        if(!Array.isArray(archive[canonical(employer)]))return;
        const html=movement(await trends(),employer);
        const node=this.shadowRoot.querySelector('.movement');
        if(node&&this.getAttribute('employer')===employer)node.innerHTML=html;
      };
      if(index<0){draw(research);update();return}
      draw(research);
      const live=await read('/atlas/api/boards?id='+index);
      const data=live||((await read('/atlas/snapshot.json'))||[])[index];
      const stats=counts(data,!live);
      const content=(stats||'<p>Company counts unavailable. The job details are still available.</p>')+research;
      draw(content);update();
      const score=activityScore(await peers,index);
      const pending=this.shadowRoot.querySelector('.activity-pending');
      if(pending)pending.outerHTML=signal(score)+quarters;
    }
  });
}
