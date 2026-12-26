import {reason} from './job-path.mjs';
import {releaseReader} from './atlas-release.mjs';
import {escapeHtml as esc} from './core.mjs';

const labels = {sql:'SQL',aws:'AWS',sap:'SAP',sas:'SAS',javascript:'JavaScript',typescript:'TypeScript',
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

const reviewedFields = [
  ['duty','responsibilities','Responsibilities'],['qualification','qualifications','Qualifications'],
  ['skill','skills','Skills in the posting'],['pay','pay','Pay'],['sponsorship','sponsorship','Sponsorship and work authorisation']
];
export function releasedBrief(groups,reviewFields=[]) {
  const pending=new Set(array(reviewFields)),keys=[];
  const sections=[];
  for(const [field,key,title] of reviewedFields){
    if(pending.has(key)||pending.has(field)||!groups?.[field]?.length)continue;
    keys.push(key);
    sections.push('<div><dt>'+title+'</dt>'+groups[field].map(q=>'<dd>'+esc(q)+'</dd>').join('')+'</div>');
  }
  if(!sections.length)return null;
  return {keys,html:'<section class="atlas-reviewed" aria-label="Reviewed job excerpts"><h4>Z2.0ai · From the employer’s posting</h4><dl>'+sections.join('')+'</dl></section>'};
}
async function appendBrief(reader,id,data,target,signal){
  const groups=await reader('job',id,data.description,signal);
  if(!groups||reader!==releaseReader()||signal.aborted||!target.isConnected)return;
  const brief=releasedBrief(groups,data.review_fields);
  const anchor=target.querySelector('.job-insight > p');
  if(!brief||!anchor)return;
  anchor.insertAdjacentHTML('afterend',brief.html);
  // Keep profile matches, eligibility and the original posting intact.
  for(const key of brief.keys){
    const field=target.querySelector('[data-original-field="'+key+'"]');
    (field?.closest('.z-more')||field)?.remove();
  }
}

export function jobDetail(data,profileSkills=[]) {
  const {description,analysis}=data;
  const reviewed=Array.isArray(data.review_fields);
  const pending=new Set(array(data.review_fields));
  const facts=reviewed ? {} : data.facts || {};
  const eligibility=array(data.export_requirements);
  const saved = new Set((Array.isArray(profileSkills)?profileSkills:String(profileSkills||'').split(',')).map(normal).filter(Boolean));
  const terms = [...new Set([...array(facts.skills),...array(analysis?.skills)].map(normal).filter(Boolean))];
  const matched = terms.filter(t=>saved.has(t));
  const other = terms.filter(t=>!saved.has(t));
  const chips = items=>items.map(t=>'<span class="term">'+esc(label(t))+'</span>').join('');
  const group = (name,items) => items.length ?
    '<section><h4>'+name+'</h4>'+chips(items.slice(0,4))+
      (items.length>4?'<details><summary>More skills ('+(items.length-4)+')</summary>'+chips(items.slice(4))+'</details>':'')+'</section>' : '';
  const evidence = (title,key,empty) => {
    const source=typeof facts[key]==='string' ? facts[key].split('\n') : facts[key];
    const quotes = [...new Set([...array(analysis?.[key]),...array(source)].map(s=>s.trim()))];
    if (pending.has(key)) empty='Under review. Check the full job description below.';
    if (!quotes.length && !empty) return '';
    return '<section'+(releaseReader()?' data-original-field="'+key+'"':'')+'><h4>'+title+'</h4>'+(quotes.length ?
      quotes.map(q=>'<p>'+esc(q)+'</p>').join('')+(pending.has(key)?'<p>Additional details are under review.</p>':'') : '<p>'+empty+'</p>')+'</section>';
  };
  return `<div class="job-insight">
    <div class="z-fit"><strong>${matched.length?matched.length+(matched.length===1?' skill matches':' skills match')+' your profile':terms.length?'Skills to check':'Role overview'}</strong>
    ${matched.length?'<span>Show how you used '+esc(label(matched[0]))+' and what changed.</span>':''}</div>
    <p>${reviewed?'AI-selected excerpts checked against the posting':analysis?'AI-selected excerpts and keyword matches':'Keyword matches from the posting'} · Check the employer’s wording below.</p>
    ${group('Also in your profile',matched)}
    ${group(saved.size?'Other skills mentioned':'Skills mentioned',other)}

    ${pending.has('skills')?'<p>Some skills are still under review.</p>':''}
    ${evidence('Pay mentions','pay',reviewed?'No verified pay details. Check the posting.':'No pay details detected.')}
    ${evidence('Sponsorship and work authorisation','sponsorship',reviewed?'No verified sponsorship information. Confirm with the employer.':'No explicit terms detected. Confirm with the employer.')}
    ${eligibility.length?'<section><h4>Export control requirements</h4>'+eligibility.map(x=>'<p>'+esc(x)+'</p>').join('')+'</section>':''}
    ${evidence('Work arrangement','workMode')}
    ${['responsibilities','qualifications'].map(key=>{
      const title=key==='responsibilities'?'Responsibilities':'Experience and qualifications';
      const content=evidence(title,key);
      return content?'<details class="z-more"><summary>'+title+'</summary>'+content+'</details>':'';
    }).join('')}
    <details class="z-more"><summary>Read full job description</summary>
    <section class="job-text"><h4>Full Job Description</h4>${formatDescription(description)}</section>
    <p>Some sections may be missing. Check the original posting before applying.</p></details>
  </div>`;
}

export function installDetails(root,read,prepareJob) {
  const lifetime=new AbortController();
  const cache=new Map();
  async function show(event) {
    const panel=event.target;
    if (!panel.matches('details[data-job]') || !panel.open || panel.dataset.loaded || panel.dataset.loading) return;
    const target=panel.querySelector('div');
    const id=panel.dataset.job;
    target.textContent='Loading description…';
    panel.dataset.loading='true';
    try {
      if (!cache.has(id)) cache.set(id,read({listing_id:id},AbortSignal.any([lifetime.signal,AbortSignal.timeout(20000)])));
      const {data,error,profileSkills}=await cache.get(id);
      if (lifetime.signal.aborted || !root.contains(panel)) return;
      if (error || typeof data?.description!=='string' || !data.description.trim()) throw Error();
      target.innerHTML=jobDetail(data,profileSkills);
      panel.querySelector('[data-role-reason]').innerHTML=reason(data.description);
      const tip=target.querySelector('.z-fit span');
      if(tip){
        panel.querySelector('[data-next-step]').textContent=tip.textContent;
        tip.remove();
      }
      if (prepareJob) {
        const button=document.createElement('button');
        button.type='button';
        button.className='btn outline';
        button.textContent='Prepare for this role';
        button.addEventListener('click',()=>prepareJob(id,data.description),{signal:lifetime.signal});
        panel.querySelector('.z-actions').prepend(button);
      }
      panel.dataset.loaded='true';
      const reader=releaseReader();
      if(reader)void appendBrief(reader,id,data,target,lifetime.signal).catch(()=>{});
    } catch {
      if (lifetime.signal.aborted || !root.contains(panel)) return;
      cache.delete(id);
      target.textContent='Description unavailable. Reopen to retry or visit the employer site.';
    } finally {
      delete panel.dataset.loading;
    }
  }
  root.addEventListener('toggle',show,true);
  return ()=>{lifetime.abort();root.removeEventListener('toggle',show,true);};
}
