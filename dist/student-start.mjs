// These are navigation choices, not profile answers. No personal information is
// saved here. The host owns each destination and every explicit task save.
const choices = [
  ['explore','I have no idea what I want to do.','Explore roles using skills from a class or project.'],
  ['practice','I know the role but lack experience.','Choose one skill to practise with a portfolio project.'],
  ['internship','I’m looking for an internship.','Check internship openings and recruiting windows.'],
  ['graduate','I’m graduating soon.','Shortlist openings and plan this week’s applications.'],
  ['sponsorship','I’m an international student.','Check the employer’s history. Past sponsorship is no guarantee.'],
  ['switch','I want to change careers.','Find roles that use your transferable skills.'],
  ['applications','I keep applying with no interviews.','Review one application and compare similar roles.'],
  ['interview','I have an interview coming up.','Use company news to prepare a question.']
];

// Only a per-tab dismissal flag survives a reload. The private workspace key
// never appears in the document or in a link.
let sequence=0;
const pending=new Map(), seen=new Set();
let active;
const question='What brings you here today?';
const avatar='<img src="/hissy/logo.svg" alt="" width="42" height="31">';

export function startHere({expanded=true,owner='guest'}={}) {
  const ticket=String(++sequence);
  const key='hs-start-seen:'+owner;
  // Capture the old panel while it is still attached. After a synchronous
  // Home refresh the detached scroll container no longer has a scrollTop.
  const restore=active?.key===key?active.snapshot():null;
  pending.set(ticket,{key,expanded,restore});
  queueMicrotask(()=>pending.delete(ticket));
  return `<hs-start class="sj-start" data-ticket="${ticket}">
    <button type="button" class="sj-launcher" aria-controls="sj-chat" aria-expanded="false"
      aria-label="Ask Hissy · ${question}" aria-haspopup="dialog">
      <span class="sj-teaser">${question}</span>
      <span class="sj-avatar">${avatar}</span>
    </button>
    <section class="sj-chat" id="sj-chat" role="dialog" aria-labelledby="sj-question" hidden>
      <div class="sj-head">
        <span class="sj-avatar">${avatar}</span>
        <div><strong>Hissy</strong><span>Career guide · ${choices.length} starting points</span></div>
        <button type="button" class="sj-minimise" aria-label="Minimise Hissy’s guide" title="Minimise">
          <svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true"><path d="M4 10H16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
      </div>
      <div class="sj-conversation">
        <p id="sj-question">${question}</p>
        <div class="sj-choices">${choices.map(([key,goal,hint])=>
        `<button type="button" data-action="journey-start" data-intent="${key}">
          <strong>${goal}</strong><span>${hint}</span></button>`).join('')}</div>
      </div>
      <button type="button" class="sj-skip">Skip for now</button>
    </section>
  </hs-start>`;
}

if(typeof customElements!=='undefined'&&!customElements.get('hs-start')){
  customElements.define('hs-start',class extends HTMLElement{
    connectedCallback(){
      const config=pending.get(this.dataset.ticket);
      if(!config)return;
      const {key,expanded,restore}=config;
      const launch=this.querySelector('.sj-launcher'),panel=this.querySelector('.sj-chat');
      const minimise=this.querySelector('.sj-minimise'),scroll=this.querySelector('.sj-conversation');
      const lifetime=this.lifetime=new AbortController();
      const options={signal:lifetime.signal};
      const large=matchMedia('(min-width: 1366px) and (min-height: 900px)');
      let opened=seen.has(key);
      try{opened=opened||sessionStorage.getItem(key)==='1';}catch{}
      const compact=()=>this.toggleAttribute('data-compact',opened||window.scrollY>48);
      compact();
      // Leave the avatar available while clearing the prompt off dashboard actions.
      if(!opened){
        const timer=setTimeout(()=>this.setAttribute('data-quiet',''),6000);
        lifetime.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
      }
      const toggle=(show,focus=false)=>{
        if(show===!panel.hidden)return;
        if(show){
          opened=true;
          seen.add(key);
          compact();
          try{sessionStorage.setItem(key,'1');}catch{}
        }
        launch.setAttribute('aria-expanded',String(show));
        launch.hidden=show;
        panel.hidden=!show;
        if(focus)(show?minimise:launch).focus({preventScroll:true});
      };
      launch.addEventListener('click',()=>{
        this.manual=true;
        toggle(true,true);
      },options);
      panel.addEventListener('click',event=>{
        if(event.target.closest('button'))toggle(false,true);
      },options);
      const outside=event=>{if(!this.contains(event.target))toggle(false);};
      document.addEventListener('pointerdown',outside,options);
      document.addEventListener('focusin',outside,options);
      document.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&!event.defaultPrevented&&!panel.hidden){
          event.preventDefault();
          toggle(false,this.contains(document.activeElement));
        }
      },options);
      // Keep a chosen conversation open while they scroll the page. A
      // first-visit hint can step aside as soon as they start browsing.
      const tidy=()=>{
        compact();
        if(!this.manual&&!this.contains(document.activeElement)&&(!large.matches||window.scrollY>48))toggle(false);
      };
      window.addEventListener('scroll',tidy,{...options,passive:true});
      large.addEventListener('change',tidy,options);
      active={host:this,key,snapshot:()=>panel.hidden?null:{
        scrollTop:scroll.scrollTop,manual:this.manual,
        focused:[...panel.querySelectorAll('button')].indexOf(document.activeElement)
      }};
      if(restore){
        this.manual=restore.manual;
        toggle(true);
        scroll.scrollTop=restore.scrollTop;
        panel.querySelectorAll('button')[restore.focused]?.focus({preventScroll:true});
      }else if(expanded&&large.matches&&!opened&&window.scrollY<=48){
        toggle(true);
      }
    }
    disconnectedCallback(){
      this.lifetime?.abort();
      if(active?.host===this)active=null;
    }
  });
}

// Only fixed copy and controls. Intent names and profile values are never inserted.
export function goalPrompt(intent,account){
  const button=(action,label,attributes='')=>'<button type="button" class="text-button" data-action="'+action+'" '+attributes+'>'+label+'</button>';
  const paths=account?button('coach','Explore related paths','data-tool="paths"'):button('radar-matches','Explore sample roles');
  const prompts=new Map([
    ['explore',['Start with a project','Pick a skill you enjoyed using in class. Search these examples for that skill and check which duties use it.']],
    ['switch',['Find a transferable skill','Choose one problem you solved at work. Look for the same problem in a different industry and compare the tools used.']],
    ['internship',['Check recruiting windows',account?'Review internship dates and deadlines in the original advert. Compare past hiring activity to decide when to check back.':'Use these archived roles for practice. Check current openings and internship dates with the employer.',button('radar-open','Compare hiring periods')]],
    ['graduate',['Plan this week’s applications','Save two openings, check the minimum experience and prepare one example for each. Try “analyst” or “associate” if the search is too narrow.',button('plan-week','Plan this week')]],
    ['sponsorship',['Check the specific vacancy','Past H-1B approvals do not guarantee sponsorship. Check the advert and ask the recruiter whether the role is eligible.',account?button('radar-open','Compare employer histories'):'']],
    ['applications',['Review one application','Open a recent application and compare your strongest example with the first requirement. Try a related role if the experience gap is large.',(account?button('coach','Compare a job description','data-tool="compare"'):'')+paths]],
    ['interview',['Turn company news into a question','Choose the employer, check the source and date, then ask how the development affects this team. Save a question for your interview.',button('radar-open','Compare company news')]]
  ]);
  if(!prompts.has(intent))return '';
  const [title,copy,actions='']=prompts.get(intent);
  return '<aside class="sj-goal"><strong>'+title+'</strong><p>'+copy+'</p><div class="sj-actions">'+actions+button('dismiss-goal','Dismiss')+'</div></aside>';
}
