import {escapeHtml as esc,safeUrl} from './core.mjs';
import {networkButton,teamFor} from './job-network.mjs';
import {dossier} from './dossier.mjs';
import {regionalAtlas} from './regional-companies.mjs';
import {evidenceFor} from './intel.mjs';
import {releaseReader} from './atlas-release.mjs';

export const firstStep='<h4 class="z-step"><span>1</span>Role details</h4>';
const unknown='The reason is unconfirmed. Ask whether the team is growing or filling an existing position.';

// Quote the vacancy itself. A rise in adverts or a company announcement cannot
// establish a vacancy's cause. Skip ambiguous, conditional and conflicting text.
export function reason(text=''){
  const lines=String(text).split(/(?<=[.!?])\s+|[\r\n]+/).map(s=>s.trim());
  const found=[];
  for(const s of lines){
    if(s.length>260||!/[.!]$/.test(s)||/\b(no|not|if|or|may|might|could|possibly|potentially|but|unless|would|never)\b/i.test(s))continue;
    const match=s.match(/^this (?:role|position|opening|job) (?:is |was )?(?:a |an )?(newly created\b|new (?:role|position)\b|created (?:to support|due to) (?:our |the )?(?:growth|expansion)\b|backfill\b|replacement (?:for (?:a departing|an outgoing|a previous|our former)|role|position)\b|(?:replaces|to replace) (?:a departing|an outgoing|a previous|our former)\b)/i);
    if(match)found.push([/backfill|replace/i.test(match[1])?'Replacement':'New role',s]);
  }
  if(!found.length||new Set(found.map(([kind])=>kind)).size>1)return unknown;
  const [kind,quote]=found[0];
  return '<strong>'+kind+'</strong> · From the posting<br>“'+esc(quote)+'”';
}

export function development(source,name,headlines=[],now=Date.now()){
  const regional=regionalAtlas(source);
  const key=name==='Anduril Industries'?'Anduril':name;
  const records=evidenceFor(Object.hasOwn(regional.companies,key)?regional:source,key);
  const recent=(day,days)=>Number.isFinite(Date.parse(day))&&Date.parse(day)<=now&&now-Date.parse(day)<=days*86400000;
  const news=[...headlines,...records].filter(e=>recent(e.published,365)&&
    safeUrl(e.url).startsWith('https:')&&e.fact&&
    (e.id==='Reviewed headline'||/\b(?:expansion|expand\w*|acquir\w*|acquisition|campus|contract|new facility|restructur\w*|layoffs?|closed|closure|launch\w*|award\w*|selected)\b/i.test(e.fact)))
    .sort((a,b)=>b.published.localeCompare(a.published))[0];
  if(news)return `<small>Company news · ${esc(news.published)}</small><p>${esc(news.fact)}</p>
    <a href="${esc(safeUrl(news.url))}" target="_blank" rel="noopener noreferrer">Read source ↗</a>
    <small>Company context only. A link to this vacancy is unconfirmed.</small>`;
  const scans=records.filter(e=>e.count>0&&recent(e.observed,30)).sort((a,b)=>a.observed.localeCompare(b.observed));
  if(scans.length>1){
    const a=scans[0],b=scans.at(-1);
    return `<small>Local listing snapshots · OC &amp; LA</small><p>${esc(a.count)} ads on ${esc(a.observed)} → ${esc(b.count)} on ${esc(b.observed)}.</p><small>Reposts and replacements can affect counts.</small>`;
  }
  return '<small>No recent company development available.</small>';
}

export function jobPath(job,actions='',back=''){
  const name=job.employer||job.company||'';
  const team=teamFor(job.title||'');
  return `<section class="z-path">
    <h4 class="z-step"><span>2</span>Why is this role open?</h4>
    <p data-role-reason>${reason(job.remoteText||job.excerpt)}</p>
    <z-job-context employer="${esc(name)}"><small>Checking company developments…</small></z-job-context>
    <h4 class="z-step"><span>3</span>Company hiring outlook</h4>
    <div data-wave-slot></div>
    <small>These estimates cover local hiring across teams. Your odds of getting this job are unknown.</small>
    <details class="z-company"><summary>Search planner and company research</summary>${dossier(name)}</details>
    <h4 class="z-step"><span>4</span>What to do next</h4>
    <p data-next-step>${back?'Check that this archived vacancy is still open before preparing your application.':'Check eligibility and tailor one CV bullet to a requirement in the posting.'}</p>
    <div class="z-actions">${actions}</div>
    <h4 class="z-step"><span>5</span>Who to contact</h4>
    <dl class="z-contacts">
      <div><dt>Potential ${team?esc(team)+' ':''}manager</dt><dd>What would you want me to deliver in the first 90 days?</dd></div>
      <div><dt>Alumni</dt><dd>What helped you stand out in the interview?</dd></div>
      <div><dt>Recruiter</dt><dd>What’s the hiring timeline for this role?</dd></div>
    </dl>
    ${networkButton(job,back)}
    <small>Choose whom to search for. Opening this brief uses no search credits.</small>
  </section>`;
}

let archive;
if(typeof customElements!=='undefined'&&!customElements.get('z-job-context')){
  customElements.define('z-job-context',class extends HTMLElement{
    connectedCallback(){
      const panel=this.closest('details');
      if(!panel||panel.open)this.load();
      else {
        const open=()=>{
          if(!panel.open)return;
          panel.removeEventListener('toggle',open);
          this.load();
        };
        panel.addEventListener('toggle',open);
      }
    }
    async load(){
      if(!this.isConnected||this.started)return;
      this.started=true;
      const name=this.getAttribute('employer');
      const slot=this.closest('.z-path').querySelector('[data-wave-slot]');
      slot.innerHTML='<hs-wave-summary employer="'+esc(name)+'">Checking forecast…</hs-wave-summary>';
      const reader=releaseReader();
      archive??=fetch('/atlas-data.json',{credentials:'omit',signal:AbortSignal.timeout(8000)})
        .then(r=>r.ok?r.json():null).catch(()=>null);
      const [data,news]=await Promise.all([archive,reader?reader('company',name):null]);
      if(!data)archive=null;
      if(!this.isConnected)return;
      this.innerHTML=development(data||{},name,reader===releaseReader()?news||[]:[]);
    }
  });
}
