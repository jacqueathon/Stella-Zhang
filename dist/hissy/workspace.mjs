import {shareButton,showJobAddress} from '../job-share.mjs';
import {employerFacts,factsCard,dutiesCard,storyCard,watchStory} from './vacancy.mjs';
// An alternative presentation of the existing workspace. The native panel owns
// the job lifecycle, request policy, entitlement checks and user actions.
import {escapeHtml as esc,safeUrl} from '../core.mjs';
import {menu,installMenus,brain,dish} from './navigation.mjs';
import {hydraIntel} from '../hydra-intel.mjs';
import {listingHeader} from '../job-feed.mjs';
import {companyLogo} from '../company-logos.mjs';
import {skillProfile} from '../atlas-plate.mjs';
import {advice,companyNote} from '../job-intelligence.mjs';
import {welcomeMessage} from './welcome.mjs';
import {strategy} from '../job-strategy.mjs';

export const enabled=()=>document.documentElement?.dataset?.hsTheme==='hissy';
const art=(key,alt='')=>`<img src="/hissy/${key}.svg" alt="${esc(alt)}">`;
const button=(action,label,cls='h-link')=>`<button type="button" class="${cls}" data-hs="${action}">${label}</button>`;
const chip=(s,cls='')=>s?`<span class="h-chip ${cls}">${esc(s)}</span>`:'';
const words=list=>new Intl.ListFormat('en-GB').format(list.slice(0,4));
const strings=list=>[...new Set((list||[]).filter(v=>typeof v==='string'&&v.trim()))];
const text=node=>node?.textContent?.trim()||'';
const section=(name,content)=>`<section class="h-card ${name}">${content}</section>`;

export function navigation(view,icon,networkTab){
  const current=view==='network'&&networkTab==='events'?'events':view;
  const item=(to,glyph,label,tab='')=>`<button type="button" data-action="nav" data-view="${to==='events'?'network':to}" ${tab?'data-tab="'+tab+'"':''} ${current===to?'aria-current="page"':''}>${to==='radar'?dish:icon(glyph)}${label}</button>`;
  return `<nav class="h-nav" aria-label="Workspace">
    ${item('home','home','Home')}
    ${menu('jobs','Jobs',icon('jobs'),item('jobs','jobs','Explore Jobs','feed')+`<button type="button" data-action="atlas">${brain}Company Insights</button>`+item('radar',null,'Hiring Radar'))}
    ${item('network','people','Network','people')}
    ${item('events','calendar','Events','events')}
    ${menu('tasks','Tasks',icon('check'),item('tasks','check','My tasks')+item('progress','progress','Progress'))}
  </nav>`;
}

export function welcome(profile,customer,taskCount){
  const name=String(profile.name||'').trim().split(/\s+/)[0];
  return `<div class="h-welcome"><h1>Welcome back${name?', <span>'+esc(name)+'</span>':''}!</h1>
    <p>${taskCount?taskCount+' open task'+(taskCount===1?'':'s')+' · ':''}${customer?'Explore new openings or pick up where you left off.':'Explore jobs, meet people and plan your next move.'}</p>
    <form role="search" aria-label="Find jobs" data-hs-search><input name="keywords" type="search" aria-label="Role or company" maxlength="100" placeholder="Search jobs or companies"><button type="submit">Find jobs</button></form>
    ${welcomeMessage}</div>
    <div class="h-launch">${[
      ['city','Company insights','data-action="atlas"'],
      ['credentials','My profile','data-action="nav" data-view="profile"'],
      ['coffee','Network','data-action="nav" data-view="network"'],
      ['checklist','My tasks','data-action="nav" data-view="tasks"']
    ].map(([key,label,attr])=>`<button type="button" ${attr}>${art(key)}${label}</button>`).join('')}</div>`;
}

const matchDomains=new Map([
  ['SoFi','sofi.com'],['DoorDash','doordash.com'],['Reddit','reddit.com'],
  ['Figma','figma.com'],['Discord','discord.com'],['Robinhood','robinhood.com'],
  ['Airbnb','airbnb.com'],['The Trade Desk','thetradedesk.com'],['Rocket Lab','rocketlabusa.com']
]);
export function listingLogoDomain(host,company){
  // Keep the card's resolved domain, including employers outside the matching boards.
  return host.querySelector('.company-mark')?.dataset.logoDomain || matchDomains.get(company);
}

export function matchHeader(job,bookmark,stamp){
  // Harbinger and any known archive employers already use companyLogo's directory.
  return listingHeader({...job,employer:job.company,domain:matchDomains.get(job.company)},bookmark,stamp);
}

export function jobHeading(tab){
  if(tab==='jobs')return `<div class="h-job-heading"><div><h1>Archived jobs</h1><p>Historical examples. Check the employer’s posting before planning an application.</p></div>${art('research')}</div>`;
  if(tab==='live')return `<div class="h-job-heading"><div><h1>My matches</h1><p>Explore roles that match your goals, skills and preferences.</p></div>${art('target')}</div>`;
  return `<div class="h-job-heading"><div><h1>Explore jobs</h1><p>Browse openings by role, location and employer.</p></div>${art('research')}</div>`;
}

// Use the same held/reviewed skills as the job controller. Never interpret
// absence of evidence as a negative fit, or a repost as a hiring decision.
export function readFit(job,profile,story){
  const tags=job.archive?skillProfile(job,profile):[];
  const matched=job.archive?tags.filter(x=>x.matched).map(x=>x.label):strings(story?.skills);
  const missing=job.archive?tags.filter(x=>!x.matched).map(x=>x.label):strings(story?.other);
  const copy=job.archive?job.requirements||'':story?.description||'';
  const tips=advice(job.title,copy,matched,companyNote(job.company,job.title));
  const total=matched.length+missing.length;
  const approach=matched.length?'Bring an example of how you used '+matched[0]+'. What did you change, and what happened next?':
    missing.length?'Pick a task that uses '+missing[0]+'. Show what you can already do and where you’d need support.':
    'Choose one responsibility from the posting. Bring a short example of a decision you made and how you measured the result.';
  return {matched,missing,total,copy,tips,approach};
}

function layout(job,icon){
  const link=safeUrl(job.url);
  const apply=label=>link?`<a class="${label?'h-primary':'h-link'}" target="_blank" rel="noopener noreferrer" href="${esc(link)}">${job.archive||job.saved?'Check posting':'Apply now'}</a>`:'';
  return `<div class="h-trail">${button('back','‹ &nbsp; '+esc(job.back),'h-back')}
    <span>${job.archive?'Archive · recheck availability':job.saved?'Saved jobs':job.feed?'Explore jobs':'My matches'}</span>
    ${button('guide',icon('info')+' Hissy’s guide','h-guide')}</div>
    <div class="h-title">${companyLogo(job.company,job.domain)}
      <div><h1 tabindex="-1">${esc(job.title)}</h1><div class="h-by"><strong>${esc(job.company)}</strong> · ${icon('pin')} ${esc(job.location||'Location not listed')}${job.date?' · '+esc(job.date):''}</div></div>
      <div class="h-actions">${button('save',icon('bookmark')+'Save job','h-btn')}${shareButton(job,'h-btn')}${apply(true)}</div>
      <div class="h-chips">${[job.salary,job.workMode,job.employment].map(s=>chip(s)).join('')}<span data-h-meta></span>
        ${button('visa','H-1B history','h-chip amber')}${button('fit','My fit','h-chip green')}${button('timeline','Timeline','h-chip green')}</div></div>
    <div class="h-grid"><div class="h-left">
      <div data-h-reading aria-live="polite" hidden></div>
      <div data-h-employer hidden></div>
      <div data-h-summary></div>
      ${section('h-story',`<div class="h-split"><div><div class="h-kicker">${icon('spark')} Z2.0ai <span data-h-version></span></div>
        <h2 data-h-title></h2><div data-h-state class="role-read-status" role="status"></div><p data-h-lead></p><div class="h-row">${button('evidence',icon('search')+' View evidence','h-btn')}${button('story',icon('spark')+' Read story','h-btn')}</div></div>
        ${button('guide',art('Fire','Hissy says FIRE. Open the guide'),'h-art')}</div>`)}
      ${section('h-fit',`<h2>How this opportunity fits you</h2><div class="h-split"><div>
        <div class="h-toggle">${button('profile','My profile')}${button('prompt','Fit prompt')}</div>
        <p data-h-fit></p><div class="h-row">${button('why',icon('search')+' Why this fit?','h-btn')}${button('practice','My prep example')}</div></div>${art('puzzle')}</div>
        <div data-h-report hidden>${button('report','Personalised report options')}</div>`)}
      ${section('h-plan',`<div class="h-split"><div><h2>How to approach this role</h2><p data-h-approach></p>
        <div class="h-row">${button('prepare','Tailor résumé','h-btn')}${button('practice','Practise an example')}</div></div>${art('map')}</div><div data-h-plan></div>`)}
      ${section('h-forecast',`${job.archive?'':hydraIntel(job.company)}<h2>Company hiring outlook</h2><div class="h-split"><div><p>Explore company-wide hiring patterns and see what changed over time. These figures cover multiple teams.</p><div class="h-row">${button('forecast','Hiring forecast','h-btn')}${button('timeline','Company timeline')}</div></div><hs-outlook></hs-outlook></div>`)}
    </div><aside>
      ${section('h-skills',`<h2>Skills to bring</h2><div data-h-skills></div>${button('details','View full job details')}${button('why','Compare my skills')}`)}
      <div data-h-contact class="role-contact"></div>
      ${section('h-next',`<h2>${art('checklist')} Your next steps</h2>
        <ol><li><strong>Tailor your résumé</strong><p data-h-step></p>${button('prepare','Tailor résumé')} · ${button('task','Add task')}</li>
        <li><strong>Reach out to an alum</strong><p>Ask what the team at ${esc(job.company)} needs from a new hire.</p>${button('contacts','Find managers &amp; alumni')}</li>
        <li><strong>${job.archive||job.saved?'Check availability':'Apply while it’s open'}</strong><p>${job.archive?'This is an archived listing. Check the employer’s site first.':'Read the original posting for current requirements and deadlines.'}</p>${apply(false)}</li></ol>`)}
      ${section('h-comic',button('comic','<span><strong>Quick apply?</strong>Read Hissy’s comic</span>'+art('inbox'),'h-link'))}
    </aside></div>
    <div class="h-footer">${button('details','Full job details &amp; sources','h-btn')}${button('back','Back to results')}</div>`;
}

// Keep the native job panel mounted so collapsing it preserves its data and
// any open subsections without closing the job or requesting a new report.
export function detailsDisclosure(scope,footer,shortcut){
  function setExpanded(expanded){
    scope.classList.toggle('h-visible',expanded);
    for(const button of [footer,shortcut]){
      button.setAttribute('aria-controls',scope.id);
      button.setAttribute('aria-expanded',String(expanded));
    }
    footer.textContent=expanded?'Hide job details & sources':'Full job details & sources';
    shortcut.textContent=expanded?'Hide full job details':'View full job details';
  }
  setExpanded(false);
  return {
    expand:()=>setExpanded(true),
    toggle(){
      const opening=!scope.classList.contains('h-visible');
      setExpanded(opening);
      if(opening){
        footer.focus({preventScroll:true});
        footer.scrollIntoView({block:'start'});
      }
    }
  };
}

export function workspace({icon,getState,openModal,task,search}){
  installMenus(document);
  let close,activePanel;
  function present(job,source,host,origin){
    if(close)close(false);
    const page=document.createElement('section');
    page.className='h-reader';
    page.setAttribute('aria-label','Job brief');
    page.innerHTML=layout(job,icon);
    const main=document.querySelector('#main');
    const top=window.scrollY;
    const live=!job.archive;
    const scope=live?main:source;
    const find=s=>page.querySelector(s);
    const native=s=>source.querySelector(s);
    const slot=name=>find('[data-h-'+name+']');
    const control=name=>find('[data-hs="'+name+'"]');
    const originalSave=()=>host.querySelector(live?'[data-action="save-posting"]':'[data-action="save-detail"]');
    const previous=document.querySelector('.h-nav [aria-current]');
    const jobs=document.querySelector('.h-nav [data-view="jobs"]');
    previous?.removeAttribute('aria-current');
    jobs?.setAttribute('aria-current','page');
    main.before(page);
    const restoreAddress=showJobAddress(find('.h-actions [data-share-job]'));
    if(live){
      activePanel=source;
      host.classList.add('h-selected');
      main.classList.add('h-source');
    }else{
      main.hidden=true;
      source.id='h-archive-details';
      source.className='h-original modal-body';
      page.append(source);
    }
    const details=detailsDisclosure(scope,find('.h-footer [data-hs="details"]'),control('details'));
    let info,prompt=false,lookup,loaded,publication,postedPay;
    function syncPublication(story){
      const catalogue=story?.catalogue;
      if(!live||!catalogue||!story.description||catalogue===loaded)return;
      loaded=catalogue;
      lookup?.abort();
      lookup=new AbortController();
      const f=employerFacts(story.description,job.title,catalogue.held);
      postedPay=f.pay.length===1&&f.pay[0].length<=52?f.pay[0]:'';
      const cards=factsCard(f)+dutiesCard(f);
      slot('employer').innerHTML=cards;
      slot('employer').hidden=!cards;
      const paint=value=>{
        if(value&&value.state===publication?.state)return;
        publication=value;
        slot('reading').innerHTML=storyCard(f,job.company,value);
        const actions=document.createElement('div');
        actions.className='h-row';
        actions.innerHTML=button('source',icon('search')+' View evidence','h-btn')+
          (value?.state==='ready'?button('read-v13',icon('spark')+' Read story','h-btn'):'');
        slot('reading').querySelector('.hs-copy').append(actions);
        slot('reading').hidden=false;
        find('.h-story').hidden=true;
      };
      paint(null);
      watchStory(catalogue.url,story.description,lookup.signal,value=>{
        if(!page.isConnected||!source.isConnected||!source.open)return;
        paint(value);
        update();
      });
    }
    function fit(){
      slot('fit').textContent=prompt?info.tips.ask:info.tips.fit;
      control('profile').setAttribute('aria-pressed',String(!prompt));
      control('prompt').setAttribute('aria-pressed',String(prompt));
    }
    function update(){
      const story=native('z-job-context');
      syncPublication(story);
      const published=publication?.state==='ready'?publication:null;
      info=readFit(job,getState().profile,story);
      const {matched,missing,total,copy,tips,approach}=info;
      const lead=text(story?.querySelector(':scope > p'));
      const news=companyNote(job.company,job.title);
      const checked=story?.overview?.question && story.overview.context;
      const waiting=live&&['loading','checking'].includes(source.dataset.roleState);
      const summary=native('[data-role-summary]');
      const contact=native('[data-role-contact]');
      const state=native('[data-role-state]');
      // The standard view owns the data. Mirror only its prepared fragments.
      for(const [name,html] of [['summary',summary?.innerHTML],['contact',contact?.innerHTML],['state',state?.innerHTML]]){
        const target=slot(name);
        if(target.innerHTML!==(html||''))target.innerHTML=html||'';
      }
      // Keep the original member overview available when there is no public V13.
      const preferNative=(!!checked||source.dataset.roleState==='failed')&&!published;
      slot('reading').hidden=!loaded||preferNative;
      find('.h-story').hidden=!!loaded&&!preferNative;
      const title=job.archive?'What stands out at '+job.company+'?':checked?'Inside this opening at '+job.company:
        'What does '+job.company+' need?';
      slot('title').textContent=title;
      slot('version').textContent=job.archive?'Archive':checked?'Job analysis':waiting?'Loading…':'Posting overview';
      slot('lead').textContent=waiting?'':checked||lead||tips.lead||news?.fact||tips.hypothesis;
      control('story').disabled=!!waiting;
      const repost=/\brepost(ed|ing)?\b/i.test(checked||lead);
      const pose=repost?'Sus':matched.length?'Fire':'Hissy-Research';
      const image=find('.h-story .h-art img');
      if(image.dataset.pose!==pose){
        image.dataset.pose=pose;
        image.src='/hissy/'+pose+'.svg';
        image.alt=(repost?'Kinda sus bro...':matched.length?'Fire.':'I read the bit they buried.')+' Open Hissy’s guide';
      }
      fit();
      const plan=document.createElement('template');
      plan.innerHTML=strategy(copy,matched,missing,approach);
      slot('approach').textContent=published?.strategy||text(plan.content.querySelector('p'))||approach;
      const columns=plan.content.querySelector('.z9-plan');
      slot('plan').replaceChildren(...(columns?[columns]:[]));
      if(published){
        const ask=document.createElement('div');
        ask.className='hs-question';
        ask.innerHTML='<strong>Ask the team</strong><p>'+esc(published.question)+'</p>';
        slot('plan').prepend(ask);
      }
      slot('step').textContent=matched.length?'Show how you used '+matched[0]+' and what improved.':'Match one achievement to a requirement in the posting.';
      const loading=live&&!source.dataset.loaded&&source.dataset.loading;
      const listingTags=strings(story?.uncomparedSkills);
      const tags=listingTags.length?listingTags:missing;
      slot('skills').innerHTML=`<p>${listingTags.length?'Skills in this posting. Add your skills to compare.':total?matched.length+' of '+total+(total===1?' skill':' skills')+' in your profile':loading?'Checking skills…':'No confirmed skill comparison yet.'}</p>
        <div class="h-chips">${matched.map(x=>chip('✓ '+x,'green')).join('')}${tags.slice(0,5).map(s=>chip(s)).join('')}</div>
        ${tags.length>5?'<details><summary>Show '+(tags.length-5)+' more</summary><div class="h-chips">'+tags.slice(5).map(s=>chip(s)).join('')+'</div></details>':''}
        <p>${esc(job.requirements||tips.ask)}</p>`;
      const fields=Array.from(source.querySelectorAll('.job-insight > section')).filter(el=>/^(Pay mentions|Work arrangement)$/.test(text(el.querySelector('h4'))))
        .map(el=>text(el.querySelector('p'))).filter(t=>t&&t.length<52&&!/no verified|under review|no pay/i.test(t));
      if(postedPay&&!fields.some(x=>/[$£€]/.test(x)))fields.unshift(postedPay);
      slot('meta').innerHTML=fields.map(s=>chip(s)).join('');
      control('visa').hidden=!host.querySelector('atlas-h1b')&&!job.sponsorship&&!native('.job-insight');
      if(!host.querySelector('atlas-h1b'))control('visa').textContent='Sponsorship';
      const save=originalSave();
      control('save').hidden=!save;
      const saved=save?.getAttribute('aria-pressed')==='true'||text(save)==='View saved job';
      control('save').innerHTML=icon(saved?'check':'bookmark')+(saved?(live?'View saved job':'Saved'):'Save job');
      slot('report').hidden=!native('.z12-request:not([hidden])');
    }
    function reveal(selector){
      details.expand();
      const target=native(selector)||source;
      target.tabIndex=-1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
    }
    const observer=new MutationObserver(()=>{
      if(!page.isConnected||!source.isConnected){closeView(false);return;}
      update();
    });
    observer.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['data-loaded','data-loading','data-role-state','hidden','aria-pressed']});
    const lifetime=new MutationObserver(()=>{
      if(!source.isConnected||!page.isConnected)closeView(false);
    });
    lifetime.observe(main.parentElement,{childList:true});
    if(live)lifetime.observe(main,{childList:true,subtree:true});
    function closeView(restore=true){
      lookup?.abort();
      observer.disconnect();lifetime.disconnect();
      if(close!==closeView)return;
      restoreAddress?.();
      activePanel=null;close=null;
      jobs?.removeAttribute('aria-current');
      previous?.setAttribute('aria-current','page');
      page.remove();
      main.hidden=false;
      main.classList.remove('h-source','h-visible');
      host.classList.remove('h-selected');
      if(live&&restore)source.open=false;
      if(restore){
        window.scrollTo({top,behavior:'instant'});
        if(origin?.isConnected)origin.focus({preventScroll:true});
        else main.querySelector('h1')?.focus({preventScroll:true});
      }
    }
    close=closeView;
    update();
    page.addEventListener('click',e=>{
      if(e.target.closest('[data-role-retry]')){native('[data-role-retry]')?.click();return;}
      const action=e.target.closest('[data-hs]')?.dataset.hs;
      if(!action)return;
      const {tips,matched,missing,approach}=info;
      const story=native('z-job-context');
      const show=(title,body)=>openModal(title,'<div class="h-popup">'+body+'</div>','HYDRASTACK');
      const promptText=publication?.question||text(native('[data-question]'))||tips.ask;
      if(action==='back')return closeView();
      if(action==='profile'||action==='prompt'){prompt=action==='prompt';fit();return;}
      if(action==='fit'){find('.h-fit').scrollIntoView({block:'center'});control('profile').focus({preventScroll:true});return;}
      if(action==='save')return originalSave()?.click();
      if(action==='details')return details.toggle();
      if(action==='timeline')return reveal('[data-job-timeline]');
      if(action==='forecast')return reveal('[data-wave-slot]');
      if(action==='source')return reveal('[data-role-body]');
      if(action==='read-v13'&&publication?.state==='ready')return show(job.company+' · V13','<p>'+esc(publication.context)+'</p><h3>How to approach this role</h3><p>'+esc(publication.strategy)+'</p><h3>Ask the team</h3><p>'+esc(publication.question)+'</p>');
      if(action==='evidence')return reveal('z-job-context');
      if(action==='report')return reveal('.z12-request');
      if(action==='contacts')return native('[data-action="job-network"]')?.click();
      if(action==='task')return task(job.title,job.company,originalSave()?.dataset.id);
      if(action==='prepare'){
        const coach=native('.z-actions button[data-tool="role"],.z-actions button.btn');
        if(coach)return coach.click();
        return show('Tailor your résumé',art('write')+'<p>'+esc(approach)+'</p><h3>Start with a result</h3><p>Try “I used '+esc(matched[0]||'a relevant skill')+' to change [process], which improved [measure] by [amount].” Replace every bracket with something you can verify.</p>');
      }
      if(action==='why'&&native('z-job-context')?.uncomparedSkills?.length)
        return show('Skills mentioned','<p>'+esc(native('z-job-context').uncomparedSkills.join(', '))+'</p><p>Add your skills to compare them with the posting.</p>');
      if(action==='why')return show('Compare my skills','<h3>Also in your profile</h3><p>'+esc(words(matched)||'No confirmed shared skills yet.')+'</p><h3>Other skills mentioned</h3><p>'+esc(missing.join(', ')||'No additional tags available.')+'</p><p>We compare the available job tags with your saved skills. Missing tags are not an assessment of your ability.</p>');
      if(action==='practice')return show('Practise an example',art('map')+'<h3>'+esc(promptText)+'</h3><p>'+esc(approach)+'</p><p>Try a 60-second answer. Name the problem, your decision, and the result you could verify.</p>');
      if(action==='visa'){
        const terms=Array.from(source.querySelectorAll('.job-insight > section')).find(el=>text(el.querySelector('h4')).startsWith('Sponsorship'));
        return show('Sponsorship & work authorisation','<p>'+esc(text(host.querySelector('atlas-h1b summary'))||'No confirmed employer history here.')+'</p><p>'+esc(job.sponsorship||text(terms?.querySelector('p'))||'Confirm the terms of this role with the employer.')+'</p><p>Past approvals do not guarantee sponsorship for this position.</p>');
      }
      if(action==='guide')return show('Hissy’s guide',art('Hissy-Research')+'<h3>Start with the posting.</h3><p>Check the evidence behind the story and confirm the role is still open.</p><h3>Find one example.</h3><p>'+esc(tips.fit)+'</p><h3>Ask the team</h3><p>'+esc(promptText)+'</p>');
      if(action==='story'){
        const paragraphs=Array.from(story?.querySelectorAll('p')||[]).filter(p=>!p.closest('.z9-strategy')).map(text);
        const context=strings(paragraphs).filter(t=>t!==text(slot('lead')));
        return show(job.company+' · Job story',context.map(s=>'<p>'+esc(s)+'</p>').join('')+
          '<h3>Prepare an example</h3><p>'+esc(approach)+'</p><h3>Ask the team</h3><p>'+esc(promptText)+'</p>');
      }
      if(action==='comic')return show('Quick apply?',`<div class="h-strip">${['Upload your résumé.','Now type it all in again.','Confirm you’re human.'].map((t,i)=>'<div><strong>'+t+'</strong>'+art(['Quick','Again','Human'][i],['Bet.','Bro u fr?','I was when I started.'][i])+'</div>').join('')}</div>`);
    });
    window.scrollTo({top:0,behavior:'instant'});
    find('h1').focus({preventScroll:true});
  }

  function openPanel(panel){
    if(!enabled()||!panel.isConnected||panel===activePanel||!panel.open)return;
    const feed=panel.matches('details[data-posting]');
    const host=panel.closest(feed?'li':'.research-card');
    if(!host||!host.closest('#main'))return;
    const story=panel.querySelector('z-job-context');
    if(!story)return;
    const save=host.querySelector('[data-action="save-posting"]');
    const company=story.getAttribute('employer');
    const title=story.getAttribute('role-title');
    const location=text(host.querySelector('.feed-copy > p'));
    const date=text(host.querySelector('.feed-copy > small'));
    const url=panel.querySelector('.z-actions a')?.href;
    const saved=panel.hasAttribute('data-saved-role');
    present({company,domain:listingLogoDomain(host,company),title,location,date,url,feed,saved,back:saved?'Saved jobs':feed?'All jobs':'My matches'},panel,host,host.querySelector('.atlas-title,summary')||save);
  }
  document.addEventListener('toggle',e=>{
    const panel=e.target;
    if(!panel.matches?.('details[data-posting],details.z-match'))return;
    if(panel.open)openPanel(panel);
    else if(panel===activePanel)close?.(false);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open],hs-theme:focus-within'))close?.();
  });
  document.addEventListener('hs-appearance',()=>{
    if(!enabled())close?.(false);
    else {
      const selected=document.querySelector('#main details[data-posting][open],#main details.z-match[open]');
      if(selected)openPanel(selected);
    }
  });
  document.addEventListener('submit',e=>{
    if(!e.target.matches?.('[data-hs-search]'))return;
    e.preventDefault();
    search(e.target.elements.keywords.value.trim());
  });
  document.addEventListener('click',e=>{
    if(!enabled()||!e.target.closest)return;
    const match=e.target.closest('#live-careers .research-card:not(.h-selected)');
    if(match&&e.target.closest('.atlas-title')){
      match.querySelector('details.z-match').open=true;
      return;
    }
    if(e.target.closest('button,a,details,summary,input,label,select,textarea,atlas-h1b'))return;
    const row=match||e.target.closest('#main[data-section="jobs"] .card, #job-feed > ul > li:not(.h-selected)');
    row?.querySelector('h3 button[data-action="job"],.atlas-title')?.click();
  });
  return {reset(){close?.(false);},archive(job,body,back){
    const source=document.createElement('div');
    source.innerHTML=body;
    present({...job,archive:true,back,location:job.city,date:'Checked '+job.lastChecked},source,source,document.activeElement);
  }};
}
