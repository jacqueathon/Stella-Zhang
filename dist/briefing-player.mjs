import {newsroom} from './hissy/newsroom.mjs';

const duration=8000;
const path={
  previous:'M14 6l-6 6 6 6',next:'M10 6l6 6-6 6',
  pause:'M9 6v12M15 6v12',play:'M8 5l10 7-10 7Z'
};
const glyph=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.4"><path d="'+path[name]+'"/></svg>';
const button=(key,label,face)=>'<button type="button" data-news="'+key+'" title="'+label+'" aria-label="'+label+'">'+face+'</button>';

// All timestamps belong to the source snapshot. Changing the headline does
// not change the reported age of the listings or issue a background request.
export function snapshotLabel(demo,updated,now=Date.now()){
  if(demo)return 'Sample data';
  const time=Date.parse(updated);
  if(!Number.isFinite(time)||time>now)return 'Workspace briefing';
  const options={day:'numeric',month:'short',year:'numeric',timeZone:'UTC'};
  if(!String(updated).includes('T'))return 'Listings · '+new Intl.DateTimeFormat('en-GB',options).format(time);
  return 'Listings · '+new Intl.DateTimeFormat('en-GB',{...options,hour:'2-digit',minute:'2-digit'}).format(time)+' UTC';
}
export function briefingFrame(){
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
export function playBriefing(root,stamp){
  const panel=root.querySelector('.mr-player');
  const list=panel?.querySelector?.('.mr-lines');
  if(!list||!list.children.length)return;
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
  const announce=()=>{get('.mr-announce').textContent=expanded?'All '+total+' updates':
    'Update '+(current+1)+' of '+total+'. '+list.firstElementChild.querySelector('strong,summary').textContent;};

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
  return ()=>{life.abort();clearTimeout(timer);observer?.disconnect();};
}

