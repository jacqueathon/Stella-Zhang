// Inline context only. Never send a job, profile or employer name to a model.
const boards=['Anduril Industries','Applied Intuition','FieldAI','LA28','CIM Group','Figma','Roku','Rocket Lab','MediaAlpha','SpaceX'];
const key=s=>String(s||'').toLowerCase().replace(/\b(incorporated|inc|llc|corporation|corp|lp)\b/g,'').replace(/[^a-z0-9]/g,'');
const aliases={andurilindustries:'anduril',spaceexplorationtechnologies:'spacex',la28careers:'la28',rocketlabusa:'rocketlab'};
const canonical=s=>aliases[key(s)]||key(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
export function dossier(company){
  return company?'<hs-dossier employer="'+esc(company)+'"></hs-dossier>':'';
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
const css=`<style>
:host{display:block;min-width:0;grid-column:1/-1;container-type:inline-size;font:15px/1.5 system-ui,sans-serif;text-align:left;white-space:normal;color:#e8f1f8}
*{box-sizing:border-box}section{margin:14px 0;background:radial-gradient(ellipse at 100% 0,#214e53,transparent 70%),#102236;border-radius:18px;padding:clamp(14px,3cqw,24px);overflow-wrap:anywhere}
small{color:#ffda97;letter-spacing:.11em;font-size:11px;font-weight:700}
h3{font-size:22px;line-height:1.25;margin:5px 0 12px;color:white}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.box,aside{border:1px solid #ffffff24;background:#ffffff0d;border-radius:12px;padding:12px}
strong{color:#92ebdc;font-size:25px;display:block}.box{font-size:13px}aside{margin-top:10px}
p{margin:6px 0}footer{font-size:12px;color:#cadaeb;margin-top:9px}
summary{cursor:pointer;color:#a8f2dd;padding:10px 0}details{margin-top:6px}
meter{display:block;width:100%;height:13px;accent-color:#78e0ce}
@container(max-width:410px){.grid{grid-template-columns:1fr}.box{display:flex;align-items:center;gap:10px;padding:6px 12px}strong{font-size:20px}}
</style>`;
const early=/\b(intern(ship)?|junior|entry.level|new grad(uate)?|early career|analyst i)\b/i;
function counts(data,saved){
  if(!Array.isArray(data?.rows)||!Number.isInteger(data.count)||!data.at)return '';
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
if(typeof customElements!=='undefined'&&!customElements.get('hs-dossier')){
  customElements.define('hs-dossier',class extends HTMLElement{
    connectedCallback(){
      if(this.shadowRoot)return;
      this.attachShadow({mode:'open'});
      const panel=this.closest('details[data-job]');
      if(panel&&!panel.open){
        const start=()=>{if(panel.open){panel.removeEventListener('toggle',start);this.render()}};
        panel.addEventListener('toggle',start);
      }else this.render();
    }
    async render(){
      const employer=this.getAttribute('employer'),id=canonical(employer);
      const index=boards.findIndex(b=>canonical(b)===id);
      const draw=body=>{this.shadowRoot.innerHTML=css+'<section aria-label="Company dossier"><small>ATLAS.AI　 /　 COMPANY DOSSIER</small><h3>'+esc(employer)+'</h3>'+body+'</section>'};
      draw('Checking company records…');
      const history=await read('/atlas-data.json');
      const name=Object.keys(history?.companies||{}).find(k=>canonical(k)===id);
      const c=history?.companies?.[name];
      let research='';
      if(c){
        const records=(c.evidence||[]).map(k=>history.evidence?.find(e=>e.id===k)).filter(Boolean).slice(0,3);
        research=`<aside><small>ARCHIVED RESEARCH · ${esc(c.asOf)}</small><p>${esc(c.assessment)}</p>
        <b>What to ask</b><p>${esc(c.action)}</p><footer>Earlier research may describe a different role. Check the requirements above.</footer></aside>
        ${records.length?'<details><summary>Read the evidence here</summary>'+records.map(r=>'<aside>'+esc(r.fact)+'<footer>'+esc(r.published||r.observed)+' · '+esc(r.limitation)+'</footer></aside>').join('')+'</details>':''}`;
      }
      if(index<0){
        if(research){draw(research);return}
        const archive=await import('./data.mjs').catch(()=>null);
        const roles=(archive?.jobs||[]).filter(job=>canonical(job.company)===id);
        if(!roles.length){
          draw('<p>No verified company research is available for this employer yet. Check the role’s location, experience requirements and start date in the listing.</p>');
          return
        }
        const skills=[...new Set(roles.flatMap(job=>job.tags||[]))].slice(0,6);
        draw('<small>ARCHIVED ROLE EVIDENCE</small><p>'+roles.length+' archived '+(roles.length===1?'role':'roles')+' · '+esc([...new Set(roles.map(job=>job.city))].join(' · '))+'</p>'+
          '<aside><b>Skills mentioned</b><p>'+esc(skills.join(' · ')||'No tags recorded')+'</p></aside>'+
          '<details><summary>Compare archived roles</summary>'+roles.map(job=>'<aside><b>'+esc(job.title)+'</b><p>'+esc(job.requirements)+'</p><footer>'+esc(job.city)+' · Checked '+esc(job.lastChecked)+'</footer></aside>').join('')+'</details>'+
          '<footer>These examples may have closed. They do not establish current hiring plans.</footer>');
        return
      }
      draw('<p>Checking the employer’s job board…</p>'+research);
      const live=await read('/atlas/api/boards?id='+index);
      const data=live||((await read('/atlas/snapshot.json'))||[])[index];
      const stats=counts(data,!live);
      draw((stats||'<p>Company counts unavailable. The job details are still available.</p>')+research+
        (!research&&data?.rows?.length?'<aside><b>Compare analyst roles</b>'+data.rows.slice(0,3).map(r=>'<p>'+esc(r[0])+' · '+esc(r[1])+'</p>').join('')+'</aside>':''));
    }
  });
}
