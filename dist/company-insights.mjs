import {escapeHtml as esc} from './core.mjs';
import {recommend,validLiveJob} from './career-research.mjs';
import {careerFocuses} from './account/profile.mjs';
import {matchRole} from './role-outlook.mjs';
import {employerIndustry} from './lead-ranking.mjs';

// Only the public, historical function index is shared across sessions.
let archive;
export function roleArchive(){
  return archive??=fetch('/role-history.json',{signal:AbortSignal.timeout(1800)})
    .then(response=>response.ok?response.json():null)
    .catch(()=>{archive=null;return null;});
}

function field(value){
  const label=careerFocuses.indexOf(value);
  if(label>=0)return value==='Career exploration'?-1:label;
  return matchRole(value);
}
function skillField(skill){
  const value=skill.toLowerCase().trim();
  if(['sql','tableau','power bi','data visualization','statistics','pandas'].includes(value))return field('Data analyst');
  if(['figma','wireframing','prototyping','ux research'].includes(value))return field('UX designer');
  if(['javascript','typescript','react','java','c++'].includes(value))return field('Software engineer');
  return field(skill);
}

// The frozen index records earlier ads by function and quarter, never live openings.
// Require a positive observation. Don't count overlapping sources as separate ads.
function archiveMatch(sample,fields){
  let best=null;
  for(const [id,weight] of fields){
    if(id<0||!sample?.[id])continue;
    const observed=Object.values(sample[id]).filter(q=>q?.archive?.count>0||q?.board?.count>0).length;
    if(!observed)continue;
    const score=weight+Math.min(4,observed);
    if(!best||score>best.score)best={score,reason:'Past '+careerFocuses[id].toLowerCase()+' listings'};
  }
  return best;
}

// Keep server identities intact. The signed-in My matches ordering already accounts
// for skills, location and optional résumé history. No second résumé query or upload.
export function rankEmployers(names,{profile={},saved=[],jobs=[],matches=[],history}={}){
  const allowed=new Set(names);
  const pins=new Set(saved.filter(name=>allowed.has(name)));
  const fields=[[field(profile.roles),14],[field(profile.focus),12],[field(profile.goal),12],
    [field(profile.experience),6],...(profile.skills||[]).map(s=>[skillField(s),8])];
  const industries=(profile.industries||'').toLowerCase().split(/[,;\n]/).map(s=>s.trim()).filter(Boolean);
  const savedJobs=new Set(jobs.map(job=>job.company));
  const recommended=[];
  for(const name of allowed){
    if(pins.has(name))continue;
    let score=0,reason;
    const at=matches.findIndex(({job})=>job.company===name);
    if(at!==-1){
      const {job,reasons}=matches[at];
      const skills=reasons.find(s=>s.startsWith('Skills mentioned: '))?.slice('Skills mentioned: '.length)
        .split(', ').slice(0,2).map(s=>profile.skills?.find(skill=>skill.toLowerCase()===s.toLowerCase())||s);
      const local=reasons.includes('Preferred area listed');
      // Keep My matches' order ahead of historical signals, even when those
      // signals happen to favour a large employer with more past listings.
      score=60-at;
      reason=skills?job.title+' · '+skills.join(', '):
        local?job.title+' in your preferred area':'Matched role · '+job.title;
    }else{
      const past=archiveMatch(history?.[name.toLowerCase()],fields);
      if(past)({score,reason}=past);
      const industry=industries.length&&employerIndustry(name)?.toLowerCase();
      if(industry&&industries.includes(industry)){
        score+=18;
        reason='Interest in '+industry;
      }
    }
    if(savedJobs.has(name)){
      score+=80;
      reason='You saved a job here';
    }
    if(score)recommended.push({name,score,reason});
  }
  recommended.sort((a,b)=>b.score-a.score);
  const savedNames=[...pins];
  return {saved:savedNames,recommended:recommended.slice(0,3),selected:savedNames[0]||recommended[0]?.name||names[0]};
}

// Use the existing Progress record. Keep edited items and linked tasks under the
// normal Progress removal flow, where the user can review what will be removed.
export function bookmarkEmployer(state,name,save,expected){
  const id='company:'+name;
  const lead=state.leads[id];
  if(save){
    if(lead)return false;
    state.leads[id]={type:'company',stage:'Saved',savedAt:new Date().toISOString()};
  }else{
    if(lead?.type!=='company'||lead.savedAt!==expected||lead.stage!=='Saved'||lead.notes||lead.referral||
       state.tasks?.some(t=>t.sourceLeadId===id))return false;
    delete state.leads[id];
  }
  return true;
}

// The Standard directory enhances the existing chooser. The native select owns the
// selection, exact employer reads, retry behaviour and expiry in both themes.
export function employersMatching(names,query){
  const find=query.trim().toLowerCase();
  return names.filter(name=>name.toLowerCase().includes(find));
}

const bookmarkIcon='<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z"/></svg>';

export function employerSearch(panel,select,preferences,history){
  const chooser=select.parentElement;
  const box=document.createElement('div');
  box.className='search';
  box.innerHTML=`<label><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    <input type="search" autocomplete="off" placeholder="Search employers" aria-label="Search employers"></label>
    <div class="shortcuts"></div>
    <div class="names" role="group" aria-label="Employers"></div>
    <div class="browse">
      <button type="button" aria-expanded="false" aria-controls="browse-list">Browse employers</button>
      <div id="browse-list" class="names" role="group" aria-label="More employers" hidden></div>
    </div>
    <div class="matches" role="status"></div>`;
  const input=box.querySelector('input'),list=box.querySelector('.names');
  const browse=box.querySelector('.browse'),toggle=browse.querySelector('button'),rest=browse.querySelector('.names');
  const shortcuts=box.querySelector('.shortcuts'),matches=box.querySelector('.matches');
  const heading=document.createElement('span');
  heading.className='directory-label';
  panel.querySelector('summary').prepend(heading);
  chooser.prepend(box);
  let names=[],others=[],model,pressed,index,shortlist=[];
  const rows=new Map(),personal=[];

  function mark(){
    pressed?.setAttribute('aria-pressed','false');
    pressed=rows.get(select.value);
    pressed?.setAttribute('aria-pressed','true');
    for(const group of [list,rest]){
      const old=group.querySelector('[tabindex="0"]');
      if(old)old.tabIndex=-1;
      const stop=pressed&&group.contains(pressed)?pressed:group.querySelector('button');
      if(stop)stop.tabIndex=0;
    }
    for(const row of shortcuts.querySelectorAll('button[value]'))row.setAttribute('aria-pressed',String(row.value===select.value));
    const reason=shortcuts.querySelector('small');
    if(reason)reason.textContent=model.recommended.find(item=>item.name===select.value)?.reason||'';
  }
  // The same button can move between search, saved, recommended and browse.
  function rowFor(name){
    if(!rows.has(name)){
      const row=document.createElement('button');
      row.type='button';
      row.value=name;
      row.tabIndex=-1;
      row.setAttribute('aria-pressed','false');
      row.setAttribute('aria-label',name);
      row.append(document.createElement('span'));
      row.firstChild.textContent=name;
      rows.set(name,row);
    }
    return rows.get(name);
  }
  function group(title,items,shortTitle=title){
    if(!items.length)return;
    const heading=document.createElement('h3');
    heading.textContent=title;
    personal.push(heading,...items.map(rowFor));
    const line=document.createElement('div');
    const links=items.slice(0,3).map(name=>`<button type="button" value="${esc(name)}">${esc(name)}</button>`);
    line.innerHTML=`<strong>${shortTitle}</strong>${links.join('')}`;
    if(items.length>3){
      const more=document.createElement('button');
      more.type='button';
      more.textContent='+'+(items.length-3);
      more.setAttribute('aria-label','Show all my employers');
      more.onclick=()=>{input.focus();list.scrollTop=0;};
      line.append(more);
    }
    shortcuts.append(line);
  }
  function showOthers(){
    // Restore just the missing rows after a search, save or removal.
    let next=rest.firstChild;
    for(const name of others){
      const row=rowFor(name);
      if(row===next)next=next.nextSibling;
      else rest.insertBefore(row,next);
    }
  }
  function filter(){
    // Reuse the same buttons in both views. A search follows the server order.
    const query=input.value.trim();
    const shown=query?employersMatching(names,query).map(rowFor):personal;
    list.replaceChildren(...shown);
    browse.hidden=!!query||!others.length;
    if(!browse.hidden&&!rest.hidden)showOthers();
    mark();
    list.scrollTop=0;
    matches.textContent=!query?'':!shown.length?'No matching employers':
      shown.length+(shown.length===1?' employer':' employers');
  }
  function expand(open){
    toggle.setAttribute('aria-expanded',String(open));
    rest.hidden=!open;
    if(open){
      showOthers();
      mark();
      rest.scrollTop=0;
    }
  }
  toggle.onclick=()=>{
    box.classList.remove('browsing');
    expand(rest.hidden);
  };
  function choose(row){
    if(!row||select.disabled)return;
    select.value=row.value;
    select.dispatchEvent(new Event('change'));
    box.classList.remove('browsing');
    if(getComputedStyle(list).display==='none'){
      if(rest.contains(row)){
        if(panel.getRootNode().activeElement===row)toggle.focus();
        expand(false);
      }
      input.blur();
      if(input.value){
        input.value='';
        return filter();
      }
    }
    mark();
  }
  input.oninput=()=>{box.classList.add('browsing');filter();};
  input.onfocus=()=>box.classList.add('browsing');
  input.onclick=input.onfocus;
  input.onkeydown=event=>{
    if(event.isComposing)return;
    const first=list.querySelector('button')||box.querySelector('.browse:not([hidden]) #browse-list:not([hidden]) button');
    if(event.key==='ArrowDown'){
      box.classList.add('browsing');
      if(first)first.focus();
      else if(!browse.hidden)toggle.focus();
    }else if(event.key==='Enter')choose(first);
    else return;
    event.preventDefault();
  };
  box.onkeydown=event=>{
    if(event.key==='Escape'){
      event.preventDefault();
      if(browse.contains(event.target)&&!rest.hidden){
        expand(false);
        toggle.focus();
        return;
      }
      input.value='';
      filter();
      input.focus();
      box.classList.remove('browsing');
    }
  };
  box.onfocusout=event=>{
    if(!box.contains(event.relatedTarget))box.classList.remove('browsing');
  };
  // Some mobile browsers move focus out of the input before firing click.
  list.onmousedown=rest.onmousedown=event=>event.preventDefault();
  box.onclick=event=>choose(event.target.closest('button[value]'));
  list.onkeydown=rest.onkeydown=event=>{
    const rows=[...event.currentTarget.querySelectorAll('button')],index=rows.indexOf(event.target);
    const previous=event.currentTarget===rest?toggle:input;
    const targets={ArrowDown:rows[index+1],ArrowUp:rows[index-1]||previous,Home:rows[0],End:rows.at(-1)};
    if(Object.hasOwn(targets,event.key)){event.preventDefault();targets[event.key]?.focus();}
  };

  function refresh(){
    const focus=panel.getRootNode().activeElement;
    const restore=list.contains(focus)||rest.contains(focus)?focus.value:null;
    for(const {name} of model?.recommended||[]){
      const row=rows.get(name);
      row?.removeAttribute('aria-description');
      row?.querySelector('small')?.remove();
    }
    // Reuse this directory's matches until a new search or a job expires.
    const options=names.length?preferences?.read():undefined;
    const now=Date.now();
    if(index!==options?.index||shortlist.some(({job})=>!validLiveJob(job,now))){
      index=options?.index;
      shortlist=index?recommend(index,options.profile,now):[];
    }
    model=rankEmployers(names,{...options,history,matches:shortlist});
    personal.length=0;
    shortcuts.replaceChildren();
    const suggested=model.recommended.map(({name,reason})=>{
      const row=rowFor(name),why=document.createElement('small');
      row.setAttribute('aria-description',reason);
      why.textContent=reason;
      row.firstChild.append(why);
      return name;
    });
    group('My employers',model.saved);
    group('Recommended for you',suggested,'For you');
    if(suggested.length)shortcuts.append(document.createElement('small'));
    const featured=new Set([...model.saved,...suggested]);
    others=names.filter(name=>!featured.has(name));
    filter();
    if(restore)rows.get(restore)?.focus();
    if(bookmark?.isConnected)paintBookmark();
    return model.selected;
  }
  function update(){
    rows.clear();
    rest.replaceChildren();
    box.hidden=select.disabled;
    names=Array.from(select.options).slice(1).map(o=>o.value);
    heading.innerHTML=(names.length===1?'Employer':'Employers')+(names.length?`<span>${names.length}</span>`:'');
    input.value='';
    box.classList.remove('browsing');
    return refresh();
  }
  const bookmark=document.createElement('button');
  bookmark.type='button';
  bookmark.className='pin';
  bookmark.innerHTML=bookmarkIcon+'<span></span>';
  bookmark.onclick=async()=>{
    const name=select.value;
    bookmark.disabled=true;
    try{
      await preferences.save(name,!model.saved.includes(name));
      if(box.isConnected)refresh();
    }catch{
      if(box.isConnected)matches.textContent='Could not update this employer. Try again.';
    }finally{bookmark.disabled=false;}
  };
  function paintBookmark(){
    const saved=model.saved.includes(select.value);
    bookmark.setAttribute('aria-pressed',String(saved));
    bookmark.setAttribute('aria-label',(saved?'Remove ':'Save ')+select.value+(saved?' from My employers':' to My employers'));
    bookmark.querySelector('span').textContent=saved?'Saved':'Save';
  }
  function enhance(details,tags){
    formatBrief(details,select.value,tags);
    if(preferences){
      paintBookmark();
      details.before(bookmark);
    }
  }
  update();
  return {update,refresh,enhance,mark,remove(){box.remove();heading.remove();}};
}

// Enhance only the directory's instance, keeping original source links and text.
function formatBrief(details,employer,mix){
  const summary=details.querySelector('summary');
  const title=summary.querySelector('strong').parentElement;
  title.className='company-name';
  const [total,date]=title.querySelector('.hint').textContent.split(' · ');
  title.innerHTML=`<span class="intel-label">Hydra Intel</span><strong>${esc(employer)}</strong><span class="hint">${esc(total)}<span>${esc(date)}</span></span>`;

  const body=details.querySelector('.body');
  const [updates,hiring,explanations,work,question]=body.querySelectorAll(':scope > section');
  const sections=[[hiring,explanations],[updates],[work,question]];
  const switcher=document.createElement('div');
  switcher.className='sections';
  switcher.setAttribute('role','group');
  switcher.setAttribute('aria-label','Brief sections');
  const news=updates.querySelector('figure')?'News &amp; financials':'Company news';
  switcher.innerHTML=`<button type="button">Hiring</button>
    <button type="button">${news}</button><button type="button">Interview prep</button>`;
  const show=index=>sections.forEach((group,i)=>{
    switcher.children[i].setAttribute('aria-pressed',String(index===i));
    for(const item of group)item.hidden=index!==i;
  });
  for(const [index,button] of [...switcher.children].entries())button.onclick=()=>show(index);
  body.querySelector('.lead').after(switcher);
  show(0);
  const tags=hiring.querySelector('.tags');
  for(const [index,tag] of [...tags.children].entries()){
    const label=document.createElement('span');
    label.className='function';
    label.textContent=mix[index].name;
    tag.firstChild.replaceWith(label);
    const track=document.createElement('i');
    track.setAttribute('aria-hidden','true');
    track.style.setProperty('--share',mix[index].percent+'%');
    tag.querySelector('b').before(track);
  }
  if(!mix.length)tags.textContent='No listings tracked for this snapshot.';
}
