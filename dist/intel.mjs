import {releaseReader} from './atlas-release.mjs';
import {dossier} from './dossier.mjs';
import {rating,timelineListings} from './role-outlook.mjs';
import {renderCompanyBackground} from './intel-background.mjs';
import {renderNetworking} from './intel-networking.mjs';
import {milestoneStyle,extraDrawings} from './intel-vectors.mjs';
import {escapeHtml as esc,safeUrl,selectEvidence} from './core.mjs';
import {companyLogo} from './company-logos.mjs';
export const intelTabs=['overview','predictions','patterns','actions'];
const labels={overview:'Company story',predictions:'Predictions',patterns:'Hiring patterns',actions:'Your next steps'};
const date=d=>validDate(d)?new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Date unknown';
function validDate(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d));}
const para=t=>`<p>${esc(t||'Not recorded in this research snapshot.')}</p>`;
const link=(url,label='Read original source ↗')=>safeUrl(url)?`<a class="source-link" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(url))}">${esc(label)}</a>`:'';
export function evidenceFor(atlas,name){return selectEvidence(atlas?.evidence||[],atlas?.companies?.[name]?.evidence||[]).filter((e,i,a)=>a.findIndex(x=>x.id===e.id)===i);}
export function timelineFor(evidence){return evidence.map(e=>({...e,timelineDate:validDate(e.published)?e.published:validDate(e.observed)?e.observed:'',dateKind:validDate(e.published)?'Published':'Discovered'})).sort((a,b)=>(a.timelineDate||'9999').localeCompare(b.timelineDate||'9999')||a.id.localeCompare(b.id));}
export function cycleCounts(evidence){const counts=new Map();for(const e of evidence){const cycle=/^C\d+/.exec(e.id)?.[0]||'Other';counts.set(cycle,(counts.get(cycle)||0)+1);}return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([label,count])=>({label,count}));}
export function renderEvidence(e){return `<article class="intel-evidence"><span class="intel-kicker">${esc(e.id)} · Published ${date(e.published)} · Checked ${date(e.observed)}</span>${para(e.fact)}${e.limitation?`<p class="intel-caution">${esc(e.limitation)}</p>`:''}${link(e.url)}</article>`;}
function chart(evidence){const bins=cycleCounts(evidence),max=Math.max(1,...bins.map(b=>b.count));return `<figure class="intel-chart"><figcaption><span class="intel-kicker">RESEARCH COVERAGE</span><h3>Evidence across reviews</h3><p>Records retained for this company by research cycle.</p></figcaption><div class="intel-bars" role="img" aria-label="${esc(bins.map(b=>`${b.label}: ${b.count} evidence records`).join('; ')||'No evidence records')}">${bins.map(b=>`<div class="intel-bar-row"><span>${esc(b.label)}</span><div><i style="width:${b.count/max*100}%"></i></div><b>${b.count}</b></div>`).join('')}</div><p class="intel-caption">Counts describe this archive, not job openings, hiring growth or the chance of an offer.</p></figure>`;}
const colours=['#9fc3f4','#7ed5ce','#c6db8e','#f3cd76','#dba8d9','#f1a88c'];
function milestone(e,i){
  const style=e.count||e.live ? {icon:'job',title:e.heading||'Local listings observed'} : milestoneStyle({title:e.fact});
  const drawing=extraDrawings[style.icon]||extraDrawings.document;
  return `<button class="intel-milestone intel-visual-milestone ${i%2?'below':'above'}" style="--milestone:${colours[i%colours.length]}" data-date="${esc(e.timelineDate)}" data-action="intel-evidence" data-id="${esc(e.id)}"><span class="intel-milestone-copy"><span class="intel-year">${e.timelineDate?e.timelineDate.slice(0,4):'Undated'}</span><span class="intel-date">${date(e.timelineDate)}</span><span class="intel-kicker">${e.timelineDate?e.dateKind:'Undated'} evidence · ${esc(e.count?"Job snapshot":e.live?"Job feed":e.id)}</span><strong>${esc(e.heading||style.title)}</strong><span class="intel-preview">${esc(e.fact)}</span><span class="intel-expand">Expand briefing ↗</span></span><span class="intel-vector"><svg viewBox="0 0 130 130" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg><span class="intel-node">${i+1}</span></span><span class="intel-connector"></span><span class="intel-track-dot"></span></button>`;
}
export function timeline(evidence){
  // Preserve the first and last observations and changes in listing counts.
  const items=timelineFor(evidence).filter((e,i,all)=>!e.count||i===all.length-1||e.count!==all[i-1]?.count);
  return `<section class="intel-panel intel-story" aria-label="Company timeline"><div class="intel-section-head"><div><span class="intel-kicker">THE COMPANY STORY</span><h3>From signals to your next move</h3><p>Select a milestone to see the source.</p></div><div class="intel-scroll-controls"><button class="btn outline small" data-action="intel-latest" aria-label="Jump to latest milestones">Latest</button><button class="btn outline small" data-action="intel-scroll" data-direction="-1" aria-label="Earlier milestones">←</button><button class="btn outline small" data-action="intel-scroll" data-direction="1" aria-label="Later milestones">→</button></div></div><div class="intel-timeline intel-visual-timeline" tabindex="0" aria-label="Scrollable evidence timeline">${items.map(milestone).join('')||'<p>No dated evidence available.</p>'}</div><p class="intel-caption">Dates show publication or discovery. Spacing and colours are illustrative.</p></section>`;}

export function listingBrief(name,data,now=Date.now()){
  const time=Date.parse(data?.observed);
  if(!Number.isFinite(time)||time>now||now-time>48*3600000||!data.titles?.length)return null;
  const count=data.titles.reduce((sum,[,n])=>sum+n,0);
  if(!Number.isSafeInteger(count)||count<1)return null;
  const examples=data.titles.slice(0,3).map(([title])=>title.slice(0,100)).join(' · ');
  const observed=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(time);
  return {id:'Recent job scan',countListings:count,live:true,observed,heading:'Latest job scan',
    fact:name+' · '+count+(count===1?' listing':' listings')+' in the feed. '+examples,
    limitation:'Latest observation across the listings shown. Examples may include multi-location roles. Listing counts do not measure new hires.'};
}

// Insert into the existing timeline without replacing controls or the current focus.
export function insertHeadlines(track,items){
  const seen=new Set(Array.from(track.querySelectorAll('.intel-preview'),n=>n.textContent.trim().toLowerCase()));
  for(const item of timelineFor(items)){
    const key=item.fact.trim().toLowerCase();
    if(seen.has(key))continue;
    seen.add(key);
    const later=Array.from(track.children).find(n=>!n.dataset.date||n.dataset.date>item.timelineDate);
    const node=track.ownerDocument.createElement('template');
    node.innerHTML=milestone(item,0);
    const button=node.content.firstElementChild;
    button.listingEvidence=item;
    track.insertBefore(button,later||null);
  }
  track.querySelector(':scope > p')?.remove();
  Array.from(track.children).forEach((node,i)=>{
    node.classList.toggle('below',i%2===1);
    node.classList.toggle('above',i%2===0);
    node.style.setProperty('--milestone',colours[i%colours.length]);
    node.querySelector('.intel-node').textContent=String(i+1);
  });
}

if(typeof customElements!=='undefined'&&!customElements.get('hs-company-story')){
  customElements.define('hs-company-story',class extends HTMLElement{
    async connectedCallback(){
      const name=this.getAttribute('employer');
      const track=this.querySelector('.intel-timeline');
      if(!name||!track)return;
      const reader=releaseReader();
      if(reader)void reader('company',name).then(items=>{
        if(items?.length&&this.isConnected&&this.getAttribute('employer')===name&&reader===releaseReader())
          insertHeadlines(track,items);
      }).catch(()=>{});
      const data=await timelineListings(name).catch(()=>null);
      const brief=listingBrief(name,data);
      const scan=this.previousElementSibling?.querySelector('.z-scan > span');
      if(scan && this.isConnected)scan.textContent=brief
        ? brief.countListings+(brief.countListings===1?' listing':' listings')+' seen · '+brief.observed
        : 'No recent listing count. Check current openings.';
      if(!brief||!this.isConnected||track.querySelector('[data-id="Recent job scan"]'))return;
      if(Array.from(track.children).some(node=>node.dataset.date>brief.observed)){
        // A more recent headline may have arrived before the listing feed.
        if(reader&&reader===releaseReader()&&Array.from(track.children).some(n=>n.listingEvidence?.id==='Reviewed headline'))
          insertHeadlines(track,[brief]);
        return;
      }
      const [entry]=timelineFor([brief]);
      track.querySelector(':scope > p')?.remove();
      track.insertAdjacentHTML('beforeend',milestone(entry,track.children.length));
      track.lastElementChild.listingEvidence=brief;
    }
  });
}

export function renderPredictionStrength(forecast){
 const level=String(forecast?.strength||'').trim().toUpperCase();
 const rated=['STRONG','MEDIUM','WEAK'].includes(level);
 return `<aside class="intel-strength" aria-label="Prediction evidence strength"><span class="intel-kicker">Prediction strength</span><strong class="intel-strength-value intel-strength-${rated?level.toLowerCase():'pending'}">${rated?level:'Not yet reviewed'}</strong>${para(forecast?.strengthNote||'More evidence is needed before assigning a rating.')}<p class="intel-caption">Evidence supporting this forecast, not your chance of getting hired. Based on the archived review.</p></aside>`;
}
function predictions(c){return `<div class="intel-forecast"><span class="intel-kicker">POSSIBLE OUTCOME · NOT CONFIRMED</span><h3>What could happen next</h3>${para(c.forecast?.text)}${renderPredictionStrength(c.forecast)}<div class="intel-forecast-meta"><span>Review deadline <b>${date(c.forecast?.deadline)}</b></span></div></div><div class="intel-two"><article class="intel-case positive"><span class="intel-kicker">SUPPORTING CASE</span><h3>Why it could happen</h3>${para(c.bull)}${c.bullLimits?para(c.bullLimits):''}</article><article class="intel-case caution"><span class="intel-kicker">COUNTEREVIDENCE</span><h3>What could get in the way</h3>${para(c.bear)}${c.bearLimits?para(c.bearLimits):''}</article></div><details class="intel-accordion" open><summary>Forecast review & outcome</summary>${para(c.forecast?.outcome)}${para(c.audit)}</details><p class="intel-caption">A research hypothesis is not a vacancy, a hiring probability or a confirmed outcome.</p>`;}
function patterns(evidence){const years=new Map();for(const e of timelineFor(evidence)){const year=validDate(e.published)?e.published.slice(0,4):'Publication date unknown';if(!years.has(year))years.set(year,[]);years.get(year).push(e);}return `<div class="intel-two">${chart(evidence)}<article class="intel-case"><span class="intel-kicker">READ THE PATTERN CAREFULLY</span><h3>Research history, not a hiring calendar.</h3><p>Explore dated announcements, role requirements and programme evidence below. Repeated research checks do not establish seasonal hiring or net-new jobs.</p><p>Missing years mean this snapshot has no linked evidence for that year. They do not mean the employer stopped hiring.</p></article></div>${[...years].sort(([a],[b])=>a.localeCompare(b)).map(([year,items])=>`<details class="intel-accordion"><summary><span>${esc(year)}</span><small>${items.length} evidence records</small></summary>${items.map(renderEvidence).join('')}</details>`).join('')}`;}
function actions(c,profile){return `<div class="intel-action"><span class="intel-kicker">TURN RESEARCH INTO A CONVERSATION</span><h3>A more informed next move.</h3>${para(c.action)}</div><div class="intel-steps"><article><b>01</b><h4>Check the opportunity</h4><p>Reopen the employer’s source. Confirm availability, graduation dates and role-specific eligibility.</p></article><article><b>02</b><h4>Prepare your evidence</h4><p>Choose a project relevant to ${esc(profile?.focus?.toLowerCase()||'your career goals')}. Explain your contribution and a measurable result.</p></article><article><b>03</b><h4>Find the right conversation</h4><p>Ask who owns the relevant work and what an early-career candidate should demonstrate.</p><button class="text-button" data-action="nav" data-view="network">Explore my network →</button></article></div><p class="intel-caption">The archived company recommendation uses the original marketing/MSBA reference profile. The preparation prompt reflects your selected profile; it is not a new AI assessment.</p>`;}
export function renderIntel(atlas,{company,tab='overview',query='',profile,canBrowse=false,saved=false}={}){
 const names=Object.keys(atlas.companies||{}).filter(n=>!query||n.toLowerCase().includes(query.trim().toLowerCase()));
 const selected=names.includes(company)?company:names[0];const c=atlas.companies[selected];
 if(!c)return '<div class="empty">No companies match this search. <button class="text-button" data-action="clear">Clear filters</button></div>';
 const ev=evidenceFor(atlas,selected),active=intelTabs.includes(tab)?tab:'overview';
 const body=c.localSnapshot?'':active==='overview'?`<div class="intel-two"><article class="intel-case"><span class="intel-kicker">THE CURRENT PICTURE</span><h3>What the research says</h3>${para(c.assessment)}<p class="intel-caption">Original reference: marketing-experienced MSBA student graduating August 2027. Not recalculated for each demo profile.</p></article>${chart(ev)}</div>`:active==='predictions'?predictions(c):active==='patterns'?`<div class="intel-original"><p class="archive-label">HISTORICAL RESEARCH · COLLECTED 31 OCT 2026 · NOT LIVE</p>${renderCompanyBackground(atlas,selected)}</div>`:actions(c,profile)+`<div class="intel-original">${renderNetworking(selected)}</div>`;
 const archive = c.localSnapshot ? ev.map(renderEvidence).join('') : `<div class="intel-tabs" role="tablist" aria-label="Company intelligence sections">${intelTabs.map(t=>`<button id="intel-tab-${t}" role="tab" aria-selected="${t===active}" aria-controls="intel-panel-${t}" tabindex="${t===active?0:-1}" data-action="intel-tab" data-tab="${t}">${labels[t]}</button>`).join('')}</div><section class="intel-tab-panel" id="intel-panel-${active}" role="tabpanel" aria-labelledby="intel-tab-${active}">${body}</section><details class="intel-accordion"><summary>Sources & full dossier <small>${ev.length} records</small></summary>${ev.map(renderEvidence).join('')}<a class="btn outline small" href="atlas-data.json" download="hydrastack-research.json">Download research snapshot</a></details><details class="intel-accordion"><summary>About these insights</summary><p>Public-source research retained from Zal Career Command. This demo uses the ${esc(atlas.cycle)} snapshot dated ${date(atlas.asOf)}; reloading does not run new research. Source dates and discovery dates are different. Recheck current roles and requirements before acting.</p>${para(c.audit)}</details>`;
 return `<div class="intel-workspace regional">
   <div class="regional-heading"><h2>Top companies</h2><span>Orange County &amp; Los Angeles · ${names.length} ${names.length===1?'company':'companies'}</span></div>
   <div class="intel-controls">
     <select aria-label="Choose a company" class="intel-select" id="intelCompany">
       ${names.map(n=>`<option ${n===selected?'selected':''}>${esc(n)}</option>`).join('')}
     </select>
   </div>
   <header class="intel-company"><div class="intel-company-name">${companyLogo(selected)}<div><h2>${esc(selected)}</h2></div></div><button class="btn outline" data-action="save" data-id="${esc('company:'+selected)}" data-type="company" aria-pressed="${saved}">${saved?'✓ Following company':'+ Follow company'}</button></header>
   ${canBrowse?'<div class="z-scan"><span role="status">Checking recent listings…</span><button class="btn" data-company-jobs data-action="jobtab" data-tab="feed">See local jobs →</button></div>':''}
   <hs-company-story employer="${esc(selected)}">${timeline(ev)}</hs-company-story>
   <hs-wave-summary employer="${esc(selected)}">${waveSummary({},selected,null,'Loading')}</hs-wave-summary>
   <details class="intel-accordion regional-more"><summary>Archived research · ${date(c.asOf)} · Not a live feed</summary>
     ${archive}${dossier(selected)}
   </details>
 </div>`;
}


function displayYear(feed,now){
  if(!fresh(feed,now))return Math.max(2027,new Date(now).getUTCFullYear());
  const pacific=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'numeric',year:'numeric'}).formatToParts(new Date(feed.as_of));
  const part=k=>Number(pacific.find(p=>p.type===k).value);
  return Math.max(2027,part('year')+Number(part('month')>=10));
}
function fresh(feed,now){
  const age=now-Date.parse(feed?.as_of);
  return Array.isArray(feed?.rows)&&age>=-300000&&age<=72*3600000;
}
export function waveSummary(data,company,feed=null,status='',now=Date.now(),compact=false) {
  const waveYear=displayYear(feed,now);
  const rows=data?.[company.trim().toLowerCase()];
  const estimates=fresh(feed,now)?feed.rows.filter(r=>r?.employer===company&&r.year===waveYear):[];
  let experimental=false;
  const cards=['Jan – Mar','Apr – Jun','Jul – Sep','Oct – Dec'].map((period,i)=>{
    const q=i+1, row=rows?.[q];
    const matches=estimates.filter(r=>r.quarter===q);
    const sample=matches.length===1?matches[0]:null;
    let label=status||'Insufficient data', value=null, level='missing';
    if(rating(row,waveYear,q)!=='Unrated'){
      value=row.probability;
      label='Validated';
      level='validated';
    }else if(Number.isSafeInteger(sample?.samples)&&sample.samples>0&&Number.isFinite(sample.probability)&&sample.probability>=0&&sample.probability<=1){
      value=sample.probability;
      if(sample.validation==='prospective-v1'&&Date.parse(sample.issued_at)<=Date.parse(feed.as_of)){
        label='Validated · Tested against observed outcomes';
        level='validated';
      }else{
        label='Experimental · Low confidence';
        level='experimental';
        experimental=true;
      }
    }
    return `<div><b>Q${q}</b> <small>${period}</small><strong>${value===null?'<span aria-label="Unavailable">—</span>':Math.round(value*100)+'%'}</strong>${compact&&level==='experimental'?'':'<span class="wave-'+level+'">'+esc(label)+'</span>'}</div>`;
  });
  return `<section class="regional-waves" aria-label="Hiring wave probabilities">
    <h3>Probability of a hiring wave · ${waveYear}</h3>
    <div class="wave-grid">${cards.join('')}</div>
    ${experimental?'<p>Experimental estimates use limited posting history across similar employers. They may share figures and have yet to be calibrated.</p>':''}
  </section>`;
}
let reader, pending, expires=0, session=0;
export function configureWaves(read){
  session++;
  reader=read;
  pending=null;
  expires=0;
}
if(typeof customElements!=='undefined'&&!customElements.get('hs-wave-summary')){
  customElements.define('hs-wave-summary',class extends HTMLElement{
    async connectedCallback(){
      const token=session;
      if(!pending||Date.now()>=expires){
        expires=Date.now()+300000;
        pending=Promise.all([
          fetch('/company-waves.json',{credentials:'omit',signal:AbortSignal.timeout(8000)})
            .then(r=>r.ok?r.json():null).catch(()=>null),
          reader?Promise.resolve().then(reader).catch(()=>null):null
        ]);
      }
      const [data,feed]=await pending;
      if(token!==session||!this.isConnected)return;
      const failed=!data||!fresh(feed,Date.now());
      if(failed)expires=0;
      this.innerHTML=waveSummary(data,this.getAttribute('employer')||'',feed,failed?'Temporarily unavailable':'',Date.now(),this.hasAttribute('compact'));
    }
  });
}
