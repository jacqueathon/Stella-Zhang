import {escapeHtml as esc, safeUrl} from './core.mjs';
import {shareButton,showJobAddress} from './job-share.mjs';
import {compareRole,loadCareerModel} from './career-coach.mjs';

const tidy=s=>String(s??'').replace(/\s+/g,' ').trim();
const key=s=>tidy(s).toLowerCase();
const names=new Map(['SQL','AWS','Excel','Power BI','JavaScript','TypeScript','Google Analytics','MATLAB','SAS','SAP','BigQuery','PyTorch','TensorFlow'].map(s=>[key(s),s]));
const display=s=>names.get(key(s))||tidy(s).replace(/^./,c=>c.toUpperCase());

// These are mentions, not assessments of ability or mandatory qualifications.
export function skillGroups(terms,profile){
  const saved=new Set((profile.skills||[]).map(key));
  const shared=[],review=[],seen=new Set();
  for(const term of terms){
    const id=key(term);
    if(!id||seen.has(id))continue;
    seen.add(id);
    (saved.has(id)?shared:review).push(display(term));
  }
  return {shared,review};
}

// Prefer a duty in the employer's own wording over company history or boilerplate.
export function roleSummary(lines){
  const heading=/^(?:(?:key|core|primary|main|job|essential) )?(?:responsibilities|duties|what you(?:['’]ll| will) do|the role|about the role|role overview|job summary|role summary)[:\s]*$/i;
  const stop=/^(?:(?:preferred|required|minimum|basic) )?(?:qualifications|requirements|benefits|compensation|experience|skills|about us|pay range)\b/i;
  const action=/^(?:(?:you(?:['’]ll| will)|this role will|the \w+ will) )?(?:build|own|analy[sz]e|partner|help|maintain|create|design|conduct|work|lead|develop|deliver|improve|support|manage|plan|coordinate|implement|research|identify|collaborate|prepare|monitor|track|evaluate|provide|drive|review|use|perform|assist|report|write|produce|test|advise)\b/i;
  const copy=lines.map(tidy).filter(Boolean);
  const start=copy.findIndex(s=>heading.test(s));
  const sentences=[];
  for(const line of copy.slice(start+1)){
    if(start!==-1 && stop.test(line))break;
    if(stop.test(line)||heading.test(line))continue;
    for(let s of line.split(/(?<=[.!?])\s+(?=[A-Z0-9])/)){
      s=s.replace(/^(?:[•*–-]\s*|(?:responsibilities|what you['’]ll do|job summary):\s*)/i,'');
      if(/^\d+\+?\s+years?\b/i.test(s))continue;
      if(s.length<18||s.length>245||/https?:|equal opportunity|reasonable accommodation|apply (now|here)|privacy policy/i.test(s))continue;
      if(!action.test(s) && (start<0||/^(?:we are|our company|about |you (?:must|have))/i.test(s)))continue;
      if(sentences.length && sentences.join(' ').length+s.length>196)return sentences.join(' ');
      if(sentences.includes(s))continue;
      sentences.push(/[.!?]$/.test(s)?s:s+'.');
      if(sentences.length===2)return sentences.join(' ');
    }
  }
  return sentences.join(' ');
}

function skillsMarkup({shared,review},profile,waiting,held){
  if(waiting||held||(!shared.length&&!review.length)){
    const message=waiting?'Checking the listing…':held?'Skills are under review. Check the original posting.':'No skills confirmed yet. Check the employer’s requirements.';
    return '<p>'+message+'</p>';
  }
  const line=(label,terms,cls,mark)=>`<section class="jb-line ${cls}"><span class="jb-mark" aria-hidden="true">${mark}</span><span><strong>${label}</strong>
    <span class="jb-terms">${esc(terms.join('  ·  '))}</span></span></section>`;
  return (shared.length?line('In your profile',shared,'jb-shared','✓'):'')+
    (review.length?line(profile.skills?.length?'Not listed in your profile':'Mentioned in the posting',review,'jb-review','+'):'');
}

const panelSelector='#live-careers .research-card > details.z-match, #job-feed > ul > li > details[data-posting]';
const text=node=>tidy(node?.textContent);
const query=(node,selector)=>node.querySelector(selector);

function present(panel,context,origin,onDispose){
  const {profile,icon,openModal}=context;
  const host=panel.parentElement;
  const source=query(panel,'z-job-context');
  const title=source.getAttribute('role-title'),company=source.getAttribute('employer');
  const location=text(query(host,'.feed-copy > p'));
  const post=safeUrl(query(panel,'.z-actions a')?.href);
  const postingLabel=panel.hasAttribute('data-saved-role')?'Check posting':'Apply now';
  const save=query(host,'[data-action="save-posting"]');
  const contacts=query(panel,'[data-action="job-network"]');
  const capturedTop=window.scrollY;
  const dlg=document.createElement('dialog');
  dlg.className='jb';
  dlg.setAttribute('aria-labelledby','jb-role');
  const get=selector=>query(dlg,selector);
  const control=name=>get('[data-jb="'+name+'"]');
  const action=(name,symbol,label,detail)=>`<button type="button" data-jb="${name}" class="jb-action" aria-haspopup="dialog">
    ${icon(symbol)}<span><strong>${esc(label)}</strong><span>${esc(detail)}</span></span>${icon('chevron')}</button>`;
  const stamp=text(query(host,'.feed-copy > small'));
  dlg.innerHTML=`<header class="jb-top">
    <span>${icon('jobs')}Job brief</span>
    <button type="button" data-jb="close" aria-label="Close job brief" autofocus>${icon('close')}</button>
  </header>
  <section class="jb-body">
    <section class="jb-heading">
      <span class="jb-logo" aria-hidden="true"></span>
      <div><h2 id="jb-role">${esc(title)}</h2><span>${esc(company)} · ${esc(location)}</span></div>
    </section>
    <section class="jb-buttons">
      ${post.startsWith('https:')?`<a href="${esc(post)}" target="_blank" rel="noopener noreferrer" aria-label="${postingLabel} at ${esc(company)} (opens in a new tab)">${postingLabel} ${icon('external')}</a>`:''}
      ${shareButton({url:panel.dataset.posting||panel.dataset.matchUrl||post})}
      ${save?`<button type="button" data-jb="save">${icon('bookmark')}<span aria-live="polite"></span></button>`:''}
    </section>
    <nav class="jb-switch" aria-label="Job brief sections">
      <button type="button" aria-pressed="true" data-jb="sources">Analysis &amp; sources</button>
      <button type="button" aria-pressed="false" data-jb="overview">Posting summary</button>
    </nav>
    <section class="jb-source"></section>
    <section class="jb-overview" hidden>
      <h3>What you’ll do</h3>
      <p class="jb-summary"></p>
      <section class="jb-skills"><h3>Skills in this posting</h3><div></div></section>
      <section class="jb-steps">
        <h3>Next steps</h3>
        ${action('resume','book','Tailor your résumé','Compare your experience with this role')}
        ${contacts?action('network','people','Find people at '+company,'Look for managers and alumni'):''}
        ${action('practice','user','Practice for the interview','Rehearse a 60-second answer')}
      </section>
      <p class="jb-stamp">${esc(stamp)}</p>
    </section>
  </section>`;
  const logo=query(host,'.company-mark');
  if(logo)get('.jb-logo').append(logo.cloneNode(true));
  else get('.jb-logo').textContent=company.slice(0,1);
  // Present the same reader first on every route. Its loading status, retry,
  // approved analysis and linked actions stay mounted when switching tabs.
  host.insertBefore(dlg,panel);
  const move=(parent,child,next=null)=>parent.moveBefore?parent.moveBefore(child,next):parent.insertBefore(child,next);
  move(get('.jb-source'),panel);
  const prepare=()=>query(panel,'.z-actions [data-catalogue-prepare],.z-actions button[data-tool="role"]');
  let copy='',groups,done=false;
  function update(){
    if(save)query(control('save'),'span').textContent=text(save);
    const waiting=panel.hasAttribute('data-loading');
    const held=Array.from(panel.querySelectorAll('.job-insight > p')).some(el=>/skills are still under review/i.test(text(el)));
    const lines=Array.from(panel.querySelectorAll('.job-insight .job-text')).at(-1);
    const fragments=Array.from(lines?.querySelectorAll('h5,h6,p,li')||[],text);
    copy=source.description||source.getAttribute('data-copy')||'';
    const summary=roleSummary(fragments.length?fragments:copy.split('\n'));
    get('.jb-summary').textContent=summary||(waiting?'Loading the job description…':'See the employer posting for the responsibilities of this role.');
    // Board tags are ranking evidence only. Respect the catalogue's review
    // holds even when the board happened to name one of those skills.
    const terms=Array.from(panel.querySelectorAll('[data-role-body] .job-insight .term'),text);
    groups=skillGroups(held?[]:terms,profile);
    get('.jb-skills div').innerHTML=skillsMarkup(groups,profile,waiting,held);
    const skill=groups.shared[0];
    control('resume').disabled=waiting;
    control('practice').disabled=waiting;
    query(control('resume'),'strong + span').textContent=skill?'Show how you used '+skill+' in a project':'Compare your experience with this role';
  }
  function switchView(full){
    get('.jb-overview').hidden=full;
    get('.jb-source').hidden=!full;
    control('sources').setAttribute('aria-pressed',String(full));
    control('overview').setAttribute('aria-pressed',String(!full));
  }
  const observer=new MutationObserver(()=>{
    if(!host.isConnected||!dlg.isConnected||!panel.isConnected)return dispose(false);
    update();
  });
  observer.observe(panel,{subtree:true,childList:true,attributes:true,attributeFilter:['data-loaded','data-loading']});
  if(save)observer.observe(save,{childList:true,subtree:true});
  for(let el=host;el;el=el.parentElement)observer.observe(el,{childList:true});
  function dispose(restore=true,keepOpen=false){
    if(done)return;
    done=true;
    restoreAddress?.();
    observer.disconnect();
    if(dlg.open)dlg.close();
    if(!keepOpen)panel.open=false;
    if(dlg.parentElement===host)move(host,panel,dlg);
    dlg.remove();
    onDispose();
    if(restore && host.isConnected){
      window.scrollTo({top:capturedTop,behavior:'instant'});
      (origin?.isConnected?origin:query(panel,'summary'))?.focus({preventScroll:true});
    }
  }
  dlg.addEventListener('cancel',e=>{e.preventDefault();dispose();});
  dlg.addEventListener('close',()=>dispose());
  dlg.addEventListener('click',async e=>{
    if(e.target===dlg&&e.clientX<dlg.getBoundingClientRect().left)return dispose();
    const button=e.target.closest('[data-jb]');
    if(!button)return;
    const type=button.dataset.jb;
    if(type==='close')return dispose();
    if(type==='sources'||type==='overview')return switchView(type==='sources');
    if(type==='save')return save.click();
    if(type==='network')return contacts.click();
    if(type==='resume'&&prepare())return prepare().click();
    const skill=groups.shared[0];
    const target=esc(title)+' · '+esc(company);
    if(type==='resume'){
      openModal('Tailor your résumé',`<h3>${target}</h3><p>Choose a project that used ${esc(skill||'a skill in the posting')}. Describe the problem, your contribution and a result you can verify.</p>`,'JOB BRIEF');
      return;
    }
    button.focus({preventScroll:true});
    let question='Which project best prepares you for the '+title+' role at '+company+'?';
    try{
      const model=await loadCareerModel();
      question=compareRole(model,profile,title+' '+copy,'',title,company).question;
    }catch{/* The role-specific fallback is available offline. */}
    if(done||!dlg.open||!dlg.isConnected||document.activeElement!==button)return;
    openModal('Practice for the interview',`<h3>${target}</h3><p>${esc(question)}</p>
      <p>Try a 60-second answer. Explain the situation, your decision and how you measured the result.</p>
      <button class="btn outline" type="button" data-action="coach-task" data-title="${esc(('Practice for '+title+' at '+company).slice(0,115))}">Review practice task</button>`,'JOB BRIEF');
  });
  update();
  dlg.showModal();
  const restoreAddress=showJobAddress(get('.jb-buttons [data-share-job]'));
  return dispose;
}

export function installBriefs(app,{isHissy,profile,icon,openModal}){
  if(!app?.addEventListener||typeof HTMLDialogElement==='undefined')return;
  let close,trigger;
  const standard=()=>!isHissy()&&profile();
  app.addEventListener('click',event=>{
    const title=event.target.closest('#live-careers .atlas-title,#job-feed .atlas-title');
    if(!title||!standard())return;
    const panel=title.closest('.research-card,li')?.querySelector(':scope > details');
    if(!panel?.matches(panelSelector))return;
    trigger=title;
    event.stopPropagation();
    panel.open=true;
  },true);
  app.addEventListener('toggle',event=>{
    const panel=event.target;
    if(!panel.matches?.(panelSelector)||!panel.open||!standard())return;
    const origin=trigger&&trigger.closest('.research-card,li')===panel.parentElement?trigger:query(panel,'summary');
    trigger=null;
    if(!query(panel,'z-job-context')||!panel.isConnected)return;
    close?.(false);
    close=present(panel,{profile:profile(),icon,openModal},origin,()=>{close=null;});
  },true);
  document.addEventListener('hs-appearance',()=>close?.(false,true));
}
