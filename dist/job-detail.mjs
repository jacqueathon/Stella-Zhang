import {v11Enabled} from './job-reading.mjs';
import {findListing,postingIdentity} from './job-resolve.mjs';
import {currentJourney,roleSummary} from './job-journey.mjs';
import {escapeHtml as esc} from './core.mjs';

const labels = {llms:'LLMs',llm:'LLM',sql:'SQL',aws:'AWS',sap:'SAP',sas:'SAS',javascript:'JavaScript',typescript:'TypeScript',
  'power bi':'Power BI',bigquery:'BigQuery',pytorch:'PyTorch',tensorflow:'TensorFlow',matlab:'MATLAB'};
const label = term => Object.hasOwn(labels,term) ? labels[term] : term.replace(/\b\w/g,c=>c.toUpperCase());
const normal = x => typeof x==='string' ? x.trim().toLowerCase().replace(/\s+/g,' ') : '';
const array = x => Array.isArray(x) ? x.filter(value=>typeof value==='string' && value.trim()) : [];

// Collected postings are plain text. Keep ambiguous lines as prose and escape
// every employer string, including text that resembles HTML or Markdown.
const sections = [
  /^(about (us|the .+|our .+)|company (and culture|overview)|who (we|you) are)$/i,
  /^(the |job |position |role )?(company|opportunity|overview|summary|role|description)$/i,
  /^(key |essential |job |primary |core )?(responsibilities|duties|duties and responsibilities|functions)$/i,
  /^(minimum |preferred |required |basic |bonus |additional )?(qualifications|skills|requirements|experience)$/i,
  /^what (you['’]ll do|you will do|you bring|we offer|we['’]re looking for)( at .+| to the role)?$/i,
  /^(base )?(salary|pay|compensation)( range)?$/i,
  /^((perks |compensation )(and|&) )?benefits$/i,
  /^(location|equal (employment )?opportunity( employer)?)$/i
];
const field = /^(education|experience|salary|location|shift|schedule|travel|employment type|job type|work arrangement|reports to|compensation|pay|hours|department|job title|qualifications|responsibilities|requirements|benefits):\s+(.+)$/i;

function formatDescription(description) {
  const blocks = [];
  let bullets = [];
  let heading = '';
  function flush() {
    if (bullets.length) blocks.push('<ul>'+bullets.join('')+'</ul>');
    bullets = [];
  }
  for (const raw of String(description ?? '').split(/\r\n?|\n/)) {
    const line = raw.trim();
    const bullet = line.match(/^(?:[•●▪◦]\s*|[-*–]\s+)(.+)$/);
    if (bullet) {
      bullets.push('<li>'+esc(bullet[1])+'</li>');
      continue;
    }
    flush();
    if (!line) continue;
    const label = line.match(field);
    if (label) {
      blocks.push('<p><strong>'+esc(label[1])+':</strong> '+esc(label[2])+'</p>');
      continue;
    }
    const marked = line.match(/^(#{1,6})\s+(.+)$/) || line.match(/^(\*\*)(.+)\*\*$/);
    const title = marked ? marked[2] : line;
    const short = title.length <= 85 && !/[.!?]$/.test(title);
    const major = short && (sections.some(pattern=>pattern.test(title.replace(/:$/,''))) || /^[^:]+:$/.test(title));
    const sub = short && !/benefits|perks/i.test(heading) &&
       /^[A-Z][a-zA-Z’'-]+,?(?: (?:[A-Z][a-zA-Z’'-]+,?|&|and|of|the|to|for))+(?: \([^()]+\))?$/.test(title);
    if (marked || major || sub) {
      const tag = !heading || major || (marked && /^#{1,2}$/.test(marked[1])) ? 'h5' : 'h6';
      blocks.push('<'+tag+'>'+esc(title)+'</'+tag+'>');
      if (tag==='h5') heading = title;
    } else {
      blocks.push('<p>'+esc(line)+'</p>');
    }
  }
  flush();
  return blocks.join('');
}

function matching(data,profileSkills){
  const saved=new Set((Array.isArray(profileSkills)?profileSkills:String(profileSkills||'').split(',')).map(normal).filter(Boolean));
  const facts=Array.isArray(data.review_fields)?{}:data.facts||{};
  const terms=array(data.review_fields).includes('skills')?[]:[...new Set([...array(facts.skills),...array(data.analysis?.skills)].map(normal).filter(Boolean))];
  return {terms,matched:terms.filter(t=>saved.has(t)),other:terms.filter(t=>!saved.has(t)),saved};
}

// Both job sources share the same disclosure markup and escaped text formatter.
function descriptionSections(description,evidence){
  return `
    ${['responsibilities','qualifications'].map(key=>{
      const title=key==='responsibilities'?'Responsibilities':'Experience and qualifications';
      const content=evidence(title,key);
      return content?'<details class="z-more"><summary>'+title+'</summary>'+content+'</details>':'';
    }).join('')}
    <details class="z-more"><summary>Read full job description</summary>
    <section class="job-text"><h4>Full Job Description</h4>${formatDescription(description)}</section>
    <p>Some sections may be missing. Check the original posting before applying.</p></details>
  `;
}

export function matchDetails({description,qualifications}){
  if(!description)return '';
  const evidence=(title,key)=>{
    if(key!=='qualifications')return '';
    const body=qualifications?formatDescription(qualifications):
      '<p>We couldn’t identify a separate qualifications section. Check the full job description below.</p>';
    return '<section class="job-text"><h4>'+title+'</h4>'+body+'</section>';
  };
  return '<div class="job-insight">'+descriptionSections(description,evidence)+'</div>';
}

export function jobDetail(data,profileSkills=[]) {
  const {description,analysis}=data;
  const reviewed=Array.isArray(data.review_fields);
  const pending=new Set(array(data.review_fields));
  const facts=reviewed ? {} : data.facts || {};
  const eligibility=array(data.export_requirements);
  const {terms,matched,other,saved}=matching(data,profileSkills);
  const chips = items=>items.map(t=>'<span class="term">'+esc(label(t))+'</span>').join('');
  const group = (name,items) => items.length ?
    '<section><h4>'+name+'</h4>'+chips(items.slice(0,4))+
      (items.length>4?'<details><summary>More skills ('+(items.length-4)+')</summary>'+chips(items.slice(4))+'</details>':'')+'</section>' : '';
  const evidence = (title,key,empty) => {
    const source=typeof facts[key]==='string' ? facts[key].split('\n') : facts[key];
    const quotes = [...new Set([...array(analysis?.[key]),...array(source)].map(s=>s.trim()))];
    if (pending.has(key)) empty='Under review. Check the full job description below.';
    if (!quotes.length && !empty) return '';
    return '<section><h4>'+title+'</h4>'+(quotes.length ?
      quotes.map(q=>'<p>'+esc(q)+'</p>').join('')+(pending.has(key)?'<p>Additional details are under review.</p>':'') : '<p>'+empty+'</p>')+'</section>';
  };
  return `<div class="job-insight">
    <div class="z-fit"><strong>${matched.length?matched.length+(matched.length===1?' skill matches':' skills match')+' your profile':terms.length?'Skills to check':'Role overview'}</strong>
    </div>
    ${group('Also in your profile',matched)}
    ${group(saved.size?'Other skills mentioned':'Skills mentioned',other)}

    ${pending.has('skills')?'<p>Some skills are still under review.</p>':''}
    ${evidence('Pay mentions','pay',reviewed?'No verified pay details. Check the posting.':'No pay details detected.')}
    ${evidence('Sponsorship and work authorisation','sponsorship',reviewed?'No verified sponsorship information. Confirm with the employer.':'No explicit terms detected. Confirm with the employer.')}
    ${eligibility.length?'<section><h4>Export control requirements</h4>'+eligibility.map(x=>'<p>'+esc(x)+'</p>').join('')+'</section>':''}
    ${evidence('Work arrangement','workMode')}
    ${descriptionSections(description,evidence)}
  </div>`;
}

// The overview RPC may omit status when no private report exists. Never
// promote a nested private report, a withheld response or a different listing.
function usableOverview(value,row){
  if(typeof value?.context!=='string'||!value.context.trim()||
     typeof value.question!=='string'||!value.question.trim())return false;
  if(value.listing_id!=null&&String(value.listing_id)!==String(row.id))return false;
  if(value.url && postingIdentity(value.url)!==postingIdentity(row.url))return false;
  if(value.private===true||value.published===false||value.stale===true)return false;
  return [value.status,value.state,value.verdict,value.visibility]
    .every(s=>s==null||/^(ready|approved|green|published|public|ok|available|active)$/i.test(s));
}

// The open panel is the only trigger. Both themes and all live entry points
// use the same detail read, the same field holds and the same overview read.
export function installDetails(root,read,prepareJob) {
  const lifetime=new AbortController();
  const cache=new Map();
  const session=currentJourney();
  const active=panel=>!lifetime.signal.aborted&&root.contains(panel)&&session===currentJourney();
  function state(panel,mode,message,retry=false){
    panel.dataset.roleState=mode;
    const status=panel.querySelector('[data-role-state]');
    if(!status)return;
    status.innerHTML=esc(message)+(retry?' <button type="button" data-role-retry>Try again</button>':'');
  }
  const handleClick=event=>{
    const saved=event.target.closest?.('.atlas-title')?.closest('li')?.querySelector('details[data-saved-role]');
    if(saved){saved.open=true;saved.querySelector('summary')?.focus();return;}
    const panel=event.target.closest?.('[data-role-retry]')?.closest('details');
    if(!panel||panel.dataset.loading)return;
    delete panel.dataset.loaded;
    show({target:panel});
  };
  async function show(event) {
    const panel=event.target;
    if (!panel.matches('details[data-job],details[data-match-url],details[data-posting]') ||
        !panel.open || panel.dataset.loaded || panel.dataset.loading) return;
    const target=(panel.dataset.matchUrl||panel.dataset.posting)?panel.querySelector('[data-role-body]'):panel.querySelector('div');
    const story=panel.querySelector('z-job-context');
    const job={url:panel.dataset.matchUrl||panel.dataset.posting,title:story?.getAttribute?.('role-title')||'',
      company:story?.getAttribute?.('employer')||'',location:panel.querySelector('[data-action="job-network"]')?.dataset?.location||''};
    const known=panel.dataset.job;
    const timeout=ms=>AbortSignal.any([lifetime.signal,AbortSignal.timeout(ms)]);
    const summary=panel.querySelector('[data-role-summary]');
    const contact=panel.querySelector('[data-role-contact]');
    // A missing optional contact source must never suppress the vacancy.
    if(!active(panel))return;
    if(contact && session?.contacts){
      try{contact.innerHTML=session.contacts(job)||'';}
      catch{contact.textContent='Contact suggestions are unavailable. Try Network to browse people.';}
    }
    panel.dataset.loading='true';
    state(panel,'loading','Checking this vacancy and its published analysis…');
    let id=known;
    try {
      const row=known?{id:known,url:job.url}:await findListing(job,read,timeout(10000));
      if(!active(panel))return;
      if(!row){
        state(panel,'unmatched','Posting only. We could not confirm a matching catalogue record. Check the employer’s listing.',true);
        if(summary)summary.innerHTML=roleSummary({title:job.title,unconfirmed:true,description:story?.getAttribute?.('data-copy')||'',
          job,profile:session?.profile,actions:!!session});
        return;
      }
      id=row.id;
      if (!cache.has(id)) cache.set(id,read({listing_id:id},timeout(20000)));
      const {data,error,profileSkills,readV11}=await cache.get(id);
      if (!active(panel)) return;
      if (error || typeof data?.description!=='string' || !data.description.trim()) throw Error();
      target.innerHTML=jobDetail(data,profileSkills);
      const {matched,other,saved}=matching(data,profileSkills);
      const pending=array(data.review_fields);
      const held=pending.includes('skills');
      const overlap=held?[]:matched.map(label);
      const additional=held?[]:other.map(label);
      // A listing tag can be shown without treating it as a skill gap.
      if(story){
        story.uncomparedSkills=saved.size?[]:additional;
        // Only after an exact catalogue read, including matches and saved jobs.
        story.catalogue={url:row.url,held:pending};
      }
      story?.setRole?.(data.description,overlap,saved.size?additional:[]);
      if(summary)summary.innerHTML=roleSummary({title:job.title,description:pending.includes('qualifications')?'':data.description,
        matched:overlap,other:additional,held,job,actions:!!session,profile:session?.profile,
        resume:session?.resume?.()||'',sponsorship:!pending.includes('sponsorship')&&array(data.analysis?.sponsorship).length>0});
      const actions=panel.querySelector('.z-actions');
      if((prepareJob||!known&&session?.prepare)&&actions?.prepend&&!actions.querySelector('[data-catalogue-prepare]')){
        const button=document.createElement('button');
        button.type='button';
        button.className='btn outline';
        button.dataset.cataloguePrepare='';
        button.textContent='Prepare for this role';
        button.addEventListener('click',()=>{
          if(!active(panel))return;
          if(!known&&session?.prepare)session.prepare({...job,excerpt:data.description,collected:true,observedLabel:row.observed||''});
          else prepareJob?.(id,data.description);
        },{signal:lifetime.signal});
        actions.querySelector('[data-action="coach"][data-tool="role"]')?.remove();
        actions.prepend(button);
      }
      panel.dataset.loaded='true';
      // Only exact, unheld catalogue entries qualify for the optional reader.
      if (v11Enabled && readV11 && known && !pending.length) story?.watchReading?.(panel,readV11,lifetime.signal);
      const control=panel.querySelector('.z12-request');
      // Never start an analysis or issue a report request automatically.
      state(panel,'checking','Checking for a published analysis…');
      if (!job.url){state(panel,'basic','Posting overview.');return;}
      try{
        const overview=await read({z12:{p_action:'overview',p_url:row.url,p_listing_id:id}},timeout(5000));
        if(!active(panel))return;
        if(usableOverview(overview,row)){
          story.overview=overview;
          story.draw();
          state(panel,'ready','Published job analysis');
        }else state(panel,'basic','Posting overview. No published analysis is available for this vacancy.');
        if(control)control.hidden=overview?.accepting!==true;
      }catch{
        if(active(panel))state(panel,'unavailable','The published analysis could not load. Showing the posting overview.',true);
      }
    } catch {
      if (!active(panel)) return;
      cache.delete(id);
      state(panel,'failed','We could not load the vacancy details. Check the original posting or retry.',true);
    } finally {
      delete panel.dataset.loading;
    }
  }
  root.addEventListener('click',handleClick);
  root.addEventListener('toggle',show,true);
  return ()=>{lifetime.abort();root.removeEventListener('toggle',show,true);root.removeEventListener('click',handleClick);};
}
