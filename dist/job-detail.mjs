import {escapeHtml as esc} from './core.mjs';

const labels = {sql:'SQL',aws:'AWS',sap:'SAP',sas:'SAS',javascript:'JavaScript',typescript:'TypeScript',
  'power bi':'Power BI',bigquery:'BigQuery',pytorch:'PyTorch',tensorflow:'TensorFlow',matlab:'MATLAB'};
const label = term => Object.hasOwn(labels,term) ? labels[term] : term.replace(/\b\w/g,c=>c.toUpperCase());
const normal = x => typeof x==='string' ? x.trim().toLowerCase().replace(/\s+/g,' ') : '';
const array = x => Array.isArray(x) ? x.filter(value=>typeof value==='string' && value.trim()) : [];

export function jobDetail(data,profileSkills=[]) {
  const {description,analysis}=data;
  const facts=data.facts || {};
  const saved = new Set((Array.isArray(profileSkills)?profileSkills:String(profileSkills||'').split(',')).map(normal).filter(Boolean));
  const terms = [...new Set([...array(facts.skills),...array(analysis?.skills)].map(normal).filter(Boolean))];
  const matched = terms.filter(t=>saved.has(t));
  const other = terms.filter(t=>!saved.has(t));
  const group = (name,items) => items.length ?
    '<section><h4>'+name+'</h4>'+items.map(t=>'<span class="term">'+esc(label(t))+'</span>').join('')+'</section>' : '';
  const evidence = (title,key,empty) => {
    const source=typeof facts[key]==='string' ? facts[key].split('\n') : facts[key];
    const quotes = [...new Set([...array(analysis?.[key]),...array(source)].map(s=>s.trim()))];
    if (!quotes.length && !empty) return '';
    return '<section><h4>'+title+'</h4>'+(quotes.length ?
      quotes.map(q=>'<p>'+esc(q)+'</p>').join('') : '<p>'+empty+'</p>')+'</section>';
  };
  return `<div class="job-insight">
    <p>${analysis?'AI-selected excerpts and keyword matches':'Keyword matches from the posting'} · Check the employer’s wording below.</p>
    ${group('Also in your profile',matched)}
    ${group(saved.size?'Other skills mentioned':'Skills mentioned',other)}
    ${matched.length?'<p>Resume tip · If relevant, show how you used '+esc(label(matched[0]))+' in a project and quantify the result.</p>':''}
    ${evidence('Pay mentions','pay','No pay details detected.')}
    ${evidence('Sponsorship and work authorisation','sponsorship','No explicit terms detected. Confirm with the employer.')}
    ${evidence('Work arrangement','workMode')}
    ${evidence('Responsibilities','responsibilities')}
    ${evidence('Experience and qualifications','qualifications')}
    <section><h4>Collected description</h4><p class="job-text">${esc(description)}</p></section>
    <p>Some sections may be missing. Check the original posting before applying.</p>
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
      if (prepareJob) {
        const button=document.createElement('button');
        button.type='button';
        button.className='btn outline';
        button.textContent='Prepare for this role';
        button.addEventListener('click',()=>prepareJob(id,data.description),{signal:lifetime.signal});
        target.querySelector('.job-insight').prepend(button);
      }
      panel.dataset.loaded='true';
    } catch {
      if (lifetime.signal.aborted || !root.contains(panel)) return;
      cache.delete(id);
      target.textContent='Description unavailable. Reopen to retry or use View job.';
    } finally {
      delete panel.dataset.loading;
    }
  }
  root.addEventListener('toggle',show,true);
  return ()=>{lifetime.abort();root.removeEventListener('toggle',show,true);};
}
