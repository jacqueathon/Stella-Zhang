import {newsroom} from './hissy/newsroom.mjs';

const duration=8000;
const path={
  previous:'M14 6l-6 6 6 6',next:'M10 6l6 6-6 6',
  pause:'M9 6v12M15 6v12',play:'M8 5l10 7-10 7Z',
  more:'m6 9 6 6 6-6',arrow:'M4 12h16m-6-6 6 6-6 6',
  jobs:'M8 7V4h8v3M3 7h18v13H3zM3 11l7 2h4l7-2m-9 1v3',
  employers:'M3 21h18M5 21V4l10-2v19m0-12h5v12M9 7h2m-2 4h2m-2 4h2',
  people:'M2 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M16 4a3 3 0 0 1 0 6m1 3a5 5 0 0 1 5 5v2',
  skills:'M12 7Q7 4 2 5v13q5-1 10 2 5-3 10-2V5Q17 4 12 7v13',
  progress:'M3 3v18h18M8 16v-5m5 5V6m5 10V9',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  tasks:'M9 6h12M9 12h12M9 18h12M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2'
};
const glyph=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.4"><path d="'+path[name]+'"/></svg>';
const button=(key,label,face)=>'<button type="button" data-news="'+key+'" title="'+label+'" aria-label="'+label+'">'+face+'</button>';

// All timestamps belong to the source snapshot. Changing the headline does
// not change the reported age of the listings or issue a background request.
export function snapshotLabel(demo,updated,now=Date.now()){
  if(demo)return 'Sample jobs';
  const time=Date.parse(updated);
  if(!Number.isFinite(time)||time>now)return 'Workspace briefing';
  const options={day:'numeric',month:'short',year:'numeric',timeZone:'UTC'};
  if(!String(updated).includes('T'))return 'Listings · '+new Intl.DateTimeFormat('en-GB',options).format(time);
  return 'Listings · '+new Intl.DateTimeFormat('en-GB',{...options,hour:'2-digit',minute:'2-digit'}).format(time)+' UTC';
}
// Both themes identify the story by its destination, independent of its position.
function topic({action,view,company,keywords}){
  if(action==='radar-open'||(action==='radar-jobs'&&company&&!keywords))return ['employers','Employers'];
  if(action==='radar-people')return ['people','Networking'];
  if(action==='radar-practise')return ['skills','Skills'];
  if(action==='atlas')return ['skills','Interview prep'];
  if(action==='source')return ['progress','Labour market'];
  if(action==='survey')return ['people','Sentiment'];
  if(action==='event-dossier')return ['calendar','Events'];
  if(action==='plan-week'||view==='tasks')return ['tasks','Tasks'];
  if(view==='progress')return ['progress','Progress'];
  return ['jobs','Openings'];
}

function digestFrame(){
  return `<section class="mr-digest" aria-label="Daily briefing">
    <header class="mr-summary">
      <div><h2>Daily briefing</h2><span class="mr-dateline"></span></div>
      <button type="button" class="mr-more" aria-expanded="false" hidden>
        <span></span>${glyph('more')}
      </button>
    </header>
    <div class="mr-body"><p class="mr-wait" role="status">Preparing your briefing…</p></div>
  </section>`;
}

function labelStories(list,{arrows=false}={}){
  for(const row of list.children){
    const action=row.querySelector('button[data-action],a.mr-source');
    const [icon,label]=topic(action.matches('a')?{action:action.dataset.topic}:action.dataset);
    row.insertAdjacentHTML('afterbegin','<span class="mr-topic">'+glyph(icon)+label+'</span>');
    if(arrows&&!action.matches('a'))action.insertAdjacentHTML('beforeend',glyph('arrow'));
  }
}

function showDigest(root,stamp){
  const panel=root.querySelector('.mr-digest');
  const list=panel?.querySelector?.('.mr-lines');
  if(!list)return;
  const more=panel.querySelector('.mr-more');
  const rows=Array.from(list.children);
  panel.querySelector('.mr-dateline').textContent=stamp;
  labelStories(list,{arrows:true});
  const limit=3;
  const setExpanded=expanded=>{
    for(const row of rows.slice(limit))row.hidden=!expanded;
    more.setAttribute('aria-expanded',String(expanded));
    more.querySelector('span').textContent=expanded?'Show fewer':'View all '+rows.length;
  };
  setExpanded(false);
  more.hidden=rows.length<=limit;
  more.addEventListener('click',()=>setExpanded(more.getAttribute('aria-expanded')!=='true'));
}

// Theme changes may arrive while the feed is loading or after the carousel
// has reordered its rows. Render from the original snapshot in both cases.
export function mountBriefing(root){
  const doc=root.ownerDocument;
  let html,stamp,hissy,stop;
  function populate(){
    if(!html)return;
    root.querySelector('.mr-body').innerHTML=html;
    stop=hissy?playBriefing(root,stamp):showDigest(root,stamp);
  }
  function render(){
    stop?.();
    hissy=doc?.documentElement.dataset.hsTheme==='hissy';
    root.innerHTML=hissy?briefingFrame():digestFrame();
    populate();
  }
  render();
  doc?.addEventListener('hs-appearance',render);
  return {
    show(content,label){
      html=content;
      stamp=label;
      populate();
    },
    destroy(){
      doc?.removeEventListener('hs-appearance',render);
      stop?.();
    }
  };
}

function briefingFrame(){
  return `<div class="mr-player" role="region" aria-roledescription="carousel" aria-label="Daily briefing">
    <header class="mr-banner">
      <div class="mr-mast">
        <h2><span class="mr-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Daily briefing</h2>
        <span class="mr-dateline"></span>
      </div>
      <div class="mr-controls" hidden>
        <button type="button" data-news="all" aria-expanded="false">View all</button>
        <div class="mr-transport">
          <span class="mr-counter"></span>
          ${button('previous','Previous update',glyph('previous'))}
          ${button('rotate','Pause briefing',glyph('pause'))}
          ${button('next','Next update',glyph('next'))}
        </div>
      </div>
    </header>
    <div class="mr-studio">${newsroom}</div>
    <div class="mr-body"><p class="mr-wait" role="status">Preparing your briefing…</p></div>
    <span class="mr-announce" role="status" aria-atomic="true"></span>
  </div>`;
}

let pausedByUser=false;
function playBriefing(root,stamp){
  const panel=root.querySelector('.mr-player');
  const list=panel?.querySelector?.('.mr-lines');
  if(!list||!list.children.length)return;
  labelStories(list);
  const life=new AbortController();
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:life.signal});
  const get=s=>panel.querySelector(s);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const narrow=matchMedia('(max-width: 760px)');
  const controls=get('.mr-controls'),toggle=get('[data-news="rotate"]'),all=get('[data-news="all"]');
  const total=list.children.length;
  let paused=pausedByUser||reduce.matches, visible=true, expanded=false, hover=false;
  let current=0,timer;
  get('.mr-dateline').textContent=stamp;
  controls.hidden=false;
  list.setAttribute('aria-label','Briefing updates');
  const announce=()=>{
    const first=list.firstElementChild;
    get('.mr-announce').textContent=expanded?'All '+total+' updates':
      'Update '+(current+1)+' of '+total+'. '+first.querySelector('.mr-topic').textContent+'. '+
      first.querySelector('strong,summary').textContent;
  };

  function schedule(){
    clearTimeout(timer);
    const active=visible&&!document.hidden&&!paused&&!expanded&&!hover&&!list.contains(document.activeElement);
    root.classList.toggle('mr-playing',active);
    if(active)timer=setTimeout(()=>move(1),duration);
  }
  function layout(direction=0){
    const slots=narrow.matches?1:3;
    Array.from(list.children).forEach((row,i)=>{
      const outside=!expanded&&i>=slots;
      row.inert=outside;
      row.setAttribute('aria-hidden',String(outside));
      row.style.setProperty('--slot',String(i));
      // Only the incoming, outgoing and still-visible rows move. Reuse the
      // original nodes, so each button keeps its own employer or vacancy.
      if(!row.animate)return;
      for(const anim of row.getAnimations())anim.cancel();
      if(!direction||reduce.matches)return;
      const end=direction===1&&i===total-1?-1:i;
      if(end>=slots&&!(direction===-1&&end===slots))return;
      const frame=n=>({visibility:'visible',transform:'translateY('+n*100+'%)'});
      row.animate([frame(end+direction),frame(end)],{duration:430,easing:'cubic-bezier(.22,.72,.28,1)'});
    });
    get('.mr-counter').textContent=(current+1)+' / '+total;
    schedule();
  }
  function move(direction){
    if(!root.isConnected||expanded)return;
    if(direction===1)list.append(list.firstElementChild);
    else list.prepend(list.lastElementChild);
    current=(current+direction+total)%total;
    layout(direction);
  }
  function rotation(){
    toggle.title=paused?'Play briefing':'Pause briefing';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.innerHTML=glyph(paused?'play':'pause');
    schedule();
  }
  function expand(value){
    expanded=value;
    panel.classList.toggle('mr-expanded',expanded);
    all.setAttribute('aria-expanded',String(expanded));
    all.textContent=expanded?'Show fewer':'View all';
    get('.mr-transport').hidden=expanded;
    if(!expanded)list.querySelectorAll('details[open]').forEach(item=>item.open=false);
    layout();
    announce();
  }
  listen(controls,'click',e=>{
    const action=e.target.closest('[data-news]')?.dataset.news;
    if(action==='all')expand(!expanded);
    if(action==='rotate'){pausedByUser=paused=!paused;rotation();}
    if(action==='previous'||action==='next'){move(action==='previous'?-1:1);announce();}
  });
  listen(list,'click',e=>{
    if(e.target.closest('summary')&&!expanded)expand(true);
  });
  listen(list,'pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;schedule();}});
  listen(list,'pointerleave',()=>{hover=false;schedule();});
  listen(list,'focusin',schedule);
  listen(list,'focusout',()=>queueMicrotask(()=>{if(!life.signal.aborted)schedule();}));
  listen(document,'visibilitychange',schedule);
  listen(reduce,'change',()=>{if(reduce.matches){paused=true;rotation();}});
  listen(narrow,'change',()=>{
    if(list.contains(document.activeElement)&&!expanded)expand(true);
    else layout();
  });
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(([entry])=>{
    if(!life.signal.aborted){visible=entry.isIntersecting&&entry.intersectionRatio>=.3;schedule();}
  },{threshold:.3});
  observer?.observe(list);
  rotation();
  layout();
  return ()=>{life.abort();clearTimeout(timer);observer?.disconnect();root.classList.remove('mr-playing');};
}

