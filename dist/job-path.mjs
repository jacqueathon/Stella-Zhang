import {shareButton} from './job-share.mjs';
import {readingBrief} from './job-reading.mjs';
import {hydraIntel} from './hydra-intel.mjs';
import {opportunity,reportControl} from './job-demand.mjs';
import {workplace} from './job-workplace.mjs';
import {strategy} from './job-strategy.mjs';
import {escapeHtml as esc,safeUrl} from './core.mjs';
import {networkButton,teamFor} from './job-network.mjs';
import {regionalAtlas} from './regional-companies.mjs';
import {evidenceFor,timeline,insertHeadlines} from './intel.mjs';
import {activity,advice,companyNote,paragraph,recent as dated} from './job-intelligence.mjs';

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

export function development(source,name,headlines=[],now=Date.now(),newsOnly=false){
  const regional=regionalAtlas(source);
  const key=name==='Anduril Industries'?'Anduril':name;
  const records=evidenceFor(Object.hasOwn(regional.companies,key)?regional:source,key);
  const recent=(day,days)=>Number.isFinite(Date.parse(day))&&Date.parse(day)<=now&&now-Date.parse(day)<=days*86400000;
  const news=[...headlines,...records].filter(e=>dated(e.published,120,now)&&
    /^https:\/\/[^@\s/]+\//i.test(safeUrl(e.url))&&e.fact&&
    (e.id==='Reviewed headline'||/\b(?:expansion|expand\w*|acquir\w*|acquisition|campus|contract|new facility|restructur\w*|layoffs?|closed|closure|launch\w*|award\w*|selected)\b/i.test(e.fact)))
    .sort((a,b)=>b.published.localeCompare(a.published))[0];
  if(news)return `<small>Company news · ${esc(news.published)}</small><p>${esc(news.fact)}</p>
    <a href="${esc(safeUrl(news.url))}" target="_blank" rel="noopener noreferrer">Read source ↗</a>
    <small>A link to this vacancy is unconfirmed.</small>`;
  if(newsOnly)return "";
  const scans=records.filter(e=>e.count>0&&recent(e.observed,30)).sort((a,b)=>a.observed.localeCompare(b.observed));
  if(scans.length>1){
    const a=scans[0],b=scans.at(-1);
    return `<small>Local listing snapshots · OC &amp; LA</small><p>${esc(a.count)} ads on ${esc(a.observed)} → ${esc(b.count)} on ${esc(b.observed)}.</p><small>Reposts and replacements can affect counts.</small>`;
  }
  return '<small>No recent company update I can verify. I’d start with the posting itself.</small>';
}

export function jobMilestones(source,name,title,now=Date.now()){
  const regional=regionalAtlas(source);
  const key=name==='Anduril Industries'?'Anduril':name;
  const records=evidenceFor(Object.hasOwn(regional.companies,key)?regional:source,key)
    .filter(e=>e.published||e.observed);
  const note=companyNote(name,title,now);
  if(note&&!records.some(e=>e.url===note.url))
    records.push({...note,id:'Company update',heading:note.source});
  return records;
}

export function jobPath(job,actions='',back='',onDemand=false){
  const name=job.employer||job.company||'';
  const copy=job.remoteText||job.excerpt||job.description;
  const initial=!back&&typeof copy==="string"?copy.slice(0,16000):"";
  const team=teamFor(job.title||'');
  return `<section class="z-path">
    <h4 class="z-step"><span>2</span>Why is this role open?</h4>
    <z-job-context employer="${esc(name)}" role-title="${esc(job.title||'')}" data-copy="${esc(initial)}" ${back?'archived':''}><small>Checking company developments…</small></z-job-context>
    ${onDemand?reportControl(job):''}
    <h4 class="z-step"><span>3</span>Company hiring outlook</h4>
    ${back?'':hydraIntel(name)}
    <p data-activity hidden></p>
    <hs-outlook></hs-outlook>
    <div data-wave-slot></div>
    <small>These estimates cover local hiring across teams. Your odds of getting this job are unknown.</small>
    <div data-job-timeline></div>
    <h4 class="z-step"><span>4</span>What to do next</h4>
    <p data-next-step>${back?'Check that this archived vacancy is still open before preparing your application.':'Check eligibility and tailor one CV bullet to a requirement in the posting.'}</p>
    <p data-question hidden></p>
    ${back?"":workplace(name,job.title)}
    <div class="z-actions">${actions}${shareButton(back?{...job,archive:true}:job)}</div>
    <h4 class="z-step"><span>5</span>Who to contact</h4>
    <div data-role-contact class="role-contact"></div>
    <dl class="z-contacts">
      <div><dt>Potential ${team?esc(team)+' ':''}manager</dt><dd>What would you want me to deliver in the first 90 days?</dd></div>
      <div><dt>Alumni</dt><dd>What helped you stand out in the interview?</dd></div>
      <div><dt>Recruiter</dt><dd>What’s the hiring timeline for this role?</dd></div>
    </dl>
    ${networkButton(job,back)}
    <small>Choose whom to search for. Opening this brief uses no search credits.</small>
  </section>`;
}

let archive, session;
export function configureJobContext(read){
  session?.lifetime.abort();
  session=typeof read==='function'?{read,cache:new Map(),lifetime:new AbortController()}:null;
}
async function observations(ctx,name){
  if(!ctx||!name)return null;
  const last=ctx.cache.get(name);
  if(last&&Date.now()-last.time<300000)return last.promise;
  const promise=Promise.resolve().then(()=>ctx.read({p_employer:name},AbortSignal.timeout(5000))).catch(()=>null);
  ctx.cache.set(name,{promise,time:Date.now()});
  return promise;
}
export function briefing(name,title,description,skills,source,now=Date.now(),other=[]){
  const note=companyNote(name,title,now);
  const direct=reason(description);
  const tips=advice(title,description,skills,note);
  const header='<div class="z9-kicker">Z2.0ai · Your briefing</div>';
  const context=note?paragraph('What changed',note.fact)+
    '<a class="z9-source" href="'+esc(note.url)+'" target="_blank" rel="noopener noreferrer">'+esc(note.source)+' · '+esc(note.published)+' ↗</a>':
    development(source||{},name,[],now);
  const why=!description?'':direct===unknown?paragraph('Possible reason',tips.hypothesis)+
    '<small>I couldn’t verify whether this is a new position or a replacement.</small>':'<p>'+direct+'</p>';
  const outlook=note&&!tips.lead?paragraph('Outlook',note.outlook):'';
  const lead=tips.lead?'<p class="z9-lead">'+esc(tips.lead)+'</p>':'';
  const deeper=description&&tips.alternative&&tips.watch?
    '<details class="z9-analysis"><summary>What could change this view?</summary>'+
    paragraph('Another explanation',tips.alternative)+paragraph('What I’d check next',tips.watch)+'</details>':'';
  const fit=description?strategy(description,skills,other,tips.fit):'';
  const columns='<div>'+context+outlook+'</div>'+(why?'<div>'+why+'</div>':'');
  return {html:header+lead+'<div class="z9-story">'+columns+'</div>'+deeper+fit,ask:tips.ask};
}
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
    setRole(description,skills,other=[]){
      this.readingGuard?.abort();
      this.other=other;
      this.description=description;
      this.skills=skills;
      this.draw();
    }
    watchReading(panel,read,signal){
      if(!this.ctx || this.ctx!==session || this.hasAttribute('archived'))return;
      this.readingGuard?.abort();
      this.readingGuard=new AbortController();
      const lifetime=AbortSignal.any([signal,this.ctx.lifetime.signal,this.readingGuard.signal]);
      const id=panel.dataset.job;
      const description=this.description;
      let revision=0, timer;
      const clear=()=>{
        ++revision;
        clearTimeout(timer);
        if(this.reading){
          this.reading=null;
          this.draw();
        }
      };
      const refresh=async()=>{
        clear();
        const current=revision;
        if(!panel.open || lifetime.aborted || this.overview)return;
        const row=await read(id,description);
        if(!row || this.overview || !this.isConnected || !panel.open || lifetime.aborted || current!==revision ||
           this.ctx!==session || panel.dataset.job!==id || this.description!==description ||
           row.until<=Date.now())return;
        this.reading=row;
        this.draw();
        timer=setTimeout(clear,row.until-Date.now());
      };
      lifetime.addEventListener('abort',clear,{once:true});
      read.listen?.(refresh,lifetime);
      panel.addEventListener('toggle',refresh,{signal:lifetime});
      refresh();
    }
    draw(){
      if(!this.isConnected||!this.started||session!==this.ctx)return;
      const section=this.closest('.z-path');
      if(!section)return;
      const direct=reason(this.description);
      const name=this.getAttribute('employer'),title=this.getAttribute('role-title');
      const archived=this.hasAttribute('archived');
      const story=archived ? briefing(name,title,this.description||'',this.skills||[],this.archive,Date.now(),this.other)
        : this.reading && !this.overview ? readingBrief(this.reading,this.skills)
        : opportunity(name,title,this.description,this.overview,direct===unknown?'':direct);
      const news=!archived && this.archive && !companyNote(name,title)
        ? development(this.archive,name,[],Date.now(),true) : '';
      const html=story.html+news, ask=story.ask;
      const expanded=this.querySelector('.z9-analysis')?.open;
      this.innerHTML=html;
      const disclosure=this.querySelector('.z9-analysis');
      if(expanded&&disclosure)disclosure.open=true;
      if(!archived){
        const tip=section.querySelector('[data-next-step]');
        tip.textContent='Ask the hiring team';
        const question=section.querySelector('[data-question]');
        question.textContent='“'+ask+'”';
        question.hidden=false;
      }
    }
    async load(){
      if(!this.isConnected||this.started)return;
      this.started=true;
      this.description??=this.getAttribute('data-copy')||'';
      this.ctx=session;
      const name=this.getAttribute('employer');
      const section=this.closest('.z-path');
      section.querySelector('[data-wave-slot]').innerHTML='<hs-wave-summary compact employer="'+esc(name)+'">Checking forecast…</hs-wave-summary>';
      this.draw();
      const history=this.hasAttribute('archived')?Promise.resolve(null):observations(this.ctx,name);
      history.then(data=>{
        if(!this.isConnected||this.ctx!==session||name!==this.getAttribute('employer'))return;
        const summary=activity(data,name);
        if(!summary)return;
        const row=section.querySelector('[data-activity]');
        row.textContent=summary+' Listings can include reposts and don’t measure hires.';
        row.hidden=false;
      });
      archive??=fetch('/atlas-data.json',{credentials:'omit',signal:AbortSignal.timeout(8000)})
        .then(r=>r.ok?r.json():null).catch(()=>null);
      this.archive=await archive;
      if(!this.archive)archive=null;
      if(!this.isConnected||session!==this.ctx)return;
      this.draw();
      const records=jobMilestones(this.archive||{},name,this.getAttribute('role-title'));
      const slot=section.querySelector('[data-job-timeline]');
      slot.innerHTML='<hs-company-story employer="'+esc(name)+'">'+timeline(records)+'</hs-company-story>';
      const track=slot.querySelector('.intel-timeline');
      const byId=new Map(records.map(e=>[e.id,e]));
      for(const button of track.querySelectorAll('[data-id]'))button.listingEvidence=byId.get(button.dataset.id);
      const data=await history;
      if(!this.isConnected||session!==this.ctx||!activity(data,name))return;
      const updates=data.days.filter(Array.isArray).filter(([day,n])=>dated(day,11,Date.now())&&Number.isSafeInteger(n)&&n>0&&
        !records.some(e=>e.count&&e.observed===day)).map(([observed,n])=>({
          id:'Active listings '+observed,observed,heading:'Active listings',count:n,
          fact:name+' · '+n+' active '+(n===1?'listing':'listings')+' observed.',
          limitation:'Listings may include reposts and do not measure hires.'
        }));
      if(updates.length)insertHeadlines(track,updates);
    }
  });
}
