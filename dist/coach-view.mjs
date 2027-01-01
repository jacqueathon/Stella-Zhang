import {escapeHtml as e,safeUrl,connectionDraft,followupDraft} from './core.mjs';
import {careerPaths,compareRole,direction,loadCareerModel,outreach,relevant,skillPatterns} from './career-coach.mjs';
import {recommend} from './career-research.mjs';
import {evidenceFor} from './intel.mjs';

const labels = {
  paths:'Explore career paths', compare:'Compare a job description', role:'Prepare for this role',
  companies:'Search company evidence', contacts:'Find relevant contacts', conversation:'Prepare talking points',
  patterns:'Compare skills across matches'
};

export function coachButton(tool,id='') {
  if(tool==='plan')return '<button type="button" class="btn outline coach-button" data-action="coach" data-tool="plan" aria-haspopup="dialog">Plan my next steps</button>';
  return `<button type="button" class="btn outline coach-button" data-action="coach" data-tool="${tool}" data-id="${e(id)}"><span aria-hidden="true">✧</span> ${labels[tool]}</button>`;
}

const card=body=>`<article class="coach-card">${body}</article>`;
const note=text=>`<p class="facts">${e(text)}</p>`;
const tags=items=>`<div class="coach-tags">${items.map(x=>'<span>'+e(x)+'</span>').join('')}</div>`;
const reason=overlap=>note(overlap.length?'Shared terms · '+overlap.slice(0,5).join(', '):'Related language in the search model');
const task=(title,label='Review task')=>`<button class="btn outline small" data-action="coach-task" data-title="${e(title)}">${label}</button>`;
const empty=note('No close match in this collection. Try a specific role, skill or topic.');
const source=(url,label)=>safeUrl(url)?`<a href="${e(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>`:'';
const draft=(id,label,value)=>`<label>${label}<textarea autocomplete="off" id="${id}" rows="4" class="draft-area">${e(value)}</textarea></label>
  <button class="btn outline small" data-action="copy" data-target="${id}">Copy ${label.toLowerCase()}</button>`;

function renderPaths(model,p) {
  const results=careerPaths(model,p);
  return note('These career paths and practice projects come from a curated library. Check live matches for open jobs.') +
    (results.map(item=>card(`<h3>${e(item.title)}</h3>${reason(item.overlap)}
      ${item.topicsToExplore.length?'<strong>Topics to explore</strong>'+tags(item.topicsToExplore):''}
      <p>${e(item.project)}</p>${task(item.project)}`)).join('') || empty);
}

function renderPatterns(model,{profile,careerIndex}) {
  const jobs=careerIndex?recommend(careerIndex,profile).map(match=>match.job):[];
  if (jobs.length<2) return note('Refresh matches to compare at least two current postings.');
  const groups=skillPatterns(model,profile,jobs);
  return note('Terms mentioned in at least two of your '+jobs.length+' current matches. Open a posting to check how the employer uses each skill.')+
    (groups.map(({skill,listed,sources})=>card(`
      <h3>${e(skill)} · ${sources.length} of ${jobs.length}</h3>
      ${note(listed?'In your skills list':'Not listed on your profile')}
      ${sources.map(j=>source(j.url,j.company+' · '+j.title)).join('')}
      ${task((listed?'Prepare a project example showing ':'Review job requirements for ')+skill)}`)).join('') ||
      note('No repeated terms found in the available skill vocabulary.'));
}

function renderContacts(model,{profile,people,jobs}) {
  const options=people.map(person=>({person,roles:jobs.filter(j=>j.company===person.company)}));
  const ranked=relevant(model,direction(profile),options,({person:x,roles})=>
    [x.focus,x.title,x.industry,x.company,...roles.flatMap(j=>[j.title,...j.tags])].join(' '));
  return note('Based on public profiles and archived roles at the same employer. An employer match does not establish who handles an opening.')+
    (ranked.map(({item:{person:x,roles},overlap})=>card(`<h3>${e(x.name)}</h3><p>${e(x.title)} · ${e(x.company)}</p>
      ${tags([x.focus,x.industry])}${roles.length?note('Archived role · '+roles[0].title):''}${reason(overlap)}${coachButton('conversation',x.id)}
      <button class="text-button" data-action="person" data-id="${e(x.id)}">Contact details</button>`)).join('')||empty);
}

function renderConversation(model,{profile,person,cue}) {
  const fallback=outreach(model,profile,person);
  const message=cue?connectionDraft(person,profile,cue):fallback.note;
  const follow=cue?followupDraft(person,profile,cue):fallback.follow;
  const questions=cue?[cue.question,...fallback.questions.slice(1)]:fallback.questions;
  return `<h3>${e(person.name)} · ${e(person.company)}</h3>
    ${note('Contact snapshot · '+person.lastChecked+' · Verify their current role first.')}
    ${source(person.sourceUrl,'Check public profile')}
    <h3>Questions to consider</h3><ol>${questions.map(q=>'<li>'+e(q)+'</li>').join('')}</ol>
    ${note('These editable templates are temporary. They never replace saved notes or send messages.')}
    ${draft('coach-intro','Connection note',message)}
    ${draft('coach-follow','Follow-up after acceptance',follow)}`;
}

const postingText=job=>job && [job.title,job.requirements,job.excerpt,...(job.tags||[])].filter(Boolean).join(' ');
function comparisonFields({job,pane}) {
  const provenance=job?.savedOnly ? 'Using the saved title. Add the job description for a closer comparison.'
    : job?.collected ? 'Collected listing · Last seen '+job.observedLabel+'. Confirm availability with the employer.'
    : job?.lastChecked ? 'Archived role · '+job.lastChecked : job ? 'Board checked '+job.checked.slice(0,10) : '';
  return `<form autocomplete="off">
    ${job?`${pane?'':`<h3>${e(job.title)} · ${e(job.company)}</h3>`}${source(job.url,'Employer posting')}
      ${note(provenance)}
      ${job.savedOnly?'<label>Job description (optional)<textarea name="posting" maxlength="18000" rows="3"></textarea></label>':''}`
      :'<label>Job description<textarea required name="posting" maxlength="18000" rows="6" placeholder="Paste a title and the responsibilities or requirements"></textarea></label>'}
    <label>Résumé or project examples (optional)<textarea name="resume" maxlength="12000" rows="3" placeholder="Add examples without contact details"></textarea></label>
    ${note('Uses your profile and this text in the current tab. Pasted text is discarded on close.')}
    <button class="btn">${pane==='practice'?'Update question':job?'Update comparison':'Compare with my profile'}</button></form>`;
}

// Only the most recent automatic question belongs here. The form and any text
// pasted into it belong to a single dialog, never to the next visit.
const lastPractice=new WeakMap();
function preparePractice({job,profile}) {
  const posting=postingText(job);
  const key=JSON.stringify([job.url,job.title,job.company,posting,profile.skills,profile.experience]);
  const last=lastPractice.get(profile);
  return {posting,key,question:last?.key===key?last.question:null};
}

function practiceResult(job,question) {
  return `<h3>Practice question</h3><p class="cr-question">${e(question)}</p>
    <p>Talk through the situation, what you did and what changed. Aim for about a minute.</p>
    ${reviewExample(job.title,'Plan a practice task')}`;
}

function practiceContent({job,notes},question) {
  return `<div class="coach-results" aria-live="polite">${practiceResult(job,question)}</div>
    ${notes?.trim()?`<section class="cr-hint"><h3>My note</h3><p>${e(notes)}</p></section>`:''}
    <details><summary>Tailor the question</summary></details>`;
}

const reviewExample=(title,label)=>task('Prepare an interview example for '+title.slice(0,115),label);

function roleComparison(root,model,context,practice) {
  const {profile,job}=context, posting=practice?.posting??postingText(job);
  if(practice){
    if(!practice.question){
      const {question}=compareRole(model,profile,posting,'',job.title,job.company);
      lastPractice.set(profile,{key:practice.key,question});
      root.innerHTML=practiceContent(context,question);
    }
    const details=root.querySelector('details');
    details.querySelector('summary').addEventListener('click',()=>{
      details.insertAdjacentHTML('beforeend',comparisonFields(context));
      bindForm();
    },{once:true});
  }else{
    root.innerHTML=comparisonFields(context)+'<div class="coach-results" aria-live="polite"></div>';
    bindForm();
  }

  function bindForm(){
    const form=root.querySelector('form'),results=root.querySelector('.coach-results');
    const run=()=>{
      const text=[posting,form.elements.posting?.value.trim()].filter(Boolean).join(' ');
      if(!text) { results.innerHTML=note('Enter a job description.'); return; }
      const {known,gaps,proof,question}=compareRole(model,profile,text,form.elements.resume.value,job?.title,job?.company);
      if(practice){
        results.innerHTML=practiceResult(job,question);
        return;
      }
      const review=reviewExample(job?.title||known[0]||gaps[0]||'this role','Review task');
      results.innerHTML=`<h3>Skills in common</h3>${known.length?tags(known):note('No direct skill overlap found.')}
        <h3>Topics to check</h3>${gaps.length?tags(gaps):note('No additional terms recognized.')}
        ${note('These are terms in the text. Check the original requirements before treating a term as a skill gap.')}
        <h3>Examples you could discuss</h3>
        ${proof.length?proof.map(s=>card(e(s))).join(''):note('Add a project describing what you did and the result.')}
        <h3>Practice question</h3><p>${e(question)}</p>
        ${review}`;
    };
    form.onsubmit=event=>{
      event.preventDefault();run();
      if(practice){
        form.closest('details').open=false;
        results.tabIndex=-1;
        results.focus();
      }
    };
    if(job&&!practice)run();
  }
}

function companySearch(root,model,{profile,atlas,company}) {
  if (!atlas) {root.innerHTML=note('Wait for company research to load or retry the company tab.');return;}
  const all=Object.keys(atlas.companies);
  root.innerHTML=`<form autocomplete="off">
    <label>Research scope<select name="scope"><option value="">All companies</option>
    ${all.map(name=>`<option ${name===company?'selected':''}>${e(name)}</option>`).join('')}</select></label>
    <label>Topic or question<input name="topic" maxlength="240" placeholder="Which internships mention analytics?"></label>
    ${note('Leave the topic blank to rank sources by your profile. Archive dated '+atlas.asOf+'.')}
    <button class="btn">Search evidence</button></form><div class="coach-results" aria-live="polite"></div>`;
  const form=root.querySelector('form'),results=root.querySelector('.coach-results');
  function run(){
    const topic=form.elements.topic.value.trim()||direction(profile);
    const scope=form.elements.scope.value;
    const items=scope?evidenceFor(atlas,scope):atlas.evidence;
    const matches=relevant(model,topic,items,x=>x.fact,4);
    results.innerHTML=matches.map(({item,overlap})=>card(`
      ${note(item.id+' · Checked '+(item.observed||'date unknown'))}<p>${e(item.fact)}</p>
      ${item.limitation?note('Limit · '+item.limitation):''}${reason(overlap)}
      ${source(item.url,'Read source')}`)).join('')||empty;
  }
  form.onsubmit=event=>{event.preventDefault();run();};
  form.elements.scope.onchange=run;
  run();
}

export async function openCoach(tool,context,openModal,modal) {
  if(!Object.hasOwn(labels,tool))return;
  const heading=context.pane==='practice'?'Practice interview':context.pane==='fit'?'Review job fit':labels[tool];
  const practice=tool==='role'&&context.pane==='practice'&&context.job&&preparePractice(context);
  const body=practice?.question?practiceContent(context,practice.question):'Loading the matching model…';
  openModal(heading,'<div class="coach"><div class="coach-content">'+body+'</div>'+
    note(context.pane==='practice'?'Practice stays in this tab. Only tasks you save are added to To-do.':'Ranked locally with a model trained on job postings. Review suggestions against the original sources.')+'</div>',
    context.pane?context.job.title+' · '+context.job.company:'HYDRASTACK / LOCAL AI');
  const root=modal.querySelector('.coach-content');
  try {
    const model=await loadCareerModel();
    if (!root.isConnected || !modal.open) return;
    switch(tool) {
      case 'paths': root.innerHTML=renderPaths(model,context.profile);break;
      case 'patterns': root.innerHTML=renderPatterns(model,context);break;
      case 'contacts': root.innerHTML=renderContacts(model,context);break;
      case 'conversation': root.innerHTML=renderConversation(model,context);break;
      case 'companies': companySearch(root,model,context);break;
      case 'role': case 'compare': roleComparison(root,model,context,practice);break;
    }
  } catch {
    if (root.isConnected) root.textContent='This tool could not load. Close it and try again. Your work is unchanged.';
  }
}
