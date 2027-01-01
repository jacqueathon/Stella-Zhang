// Navigation only. Keep the active goal in the mounted component, never in
// the profile, an application, the URL or persistent storage.
const groups=[
  ['Explore', 'What brings you here today?', [
    ['explore','Find my path','career-compass','Explore roles by skill'],
    ['practice','Build skills','puzzle','Try a portfolio project'],
    ['internship','Internships','case','Find a placement'],
    ['switch','Switch careers','map','Use transferable skills']
  ]],
  ['Get hired', 'What’s your next move?', [
    ['graduate','Grad jobs','rocket','Plan my applications'],
    ['sponsorship','Sponsorship','research','Check H-1B history'],
    ['applications','No replies?','inbox','Review an application'],
    ['interview','Interview prep','conversation','Research a company']
  ]]
];
const avatar='<span class="sj-avatar"><img src="/hissy/logo.svg" alt="" width="42" height="31"></span>';
const svg=d=>'<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="'+d+'"/></svg>';

// The same tiles, labels and actions serve both themes. Only the artwork
// changes. All Standard icons use a shared navy outline and blue accents.
const standardArt={
  explore:`<circle cx="32" cy="24" r="19" fill="#fff"/>
    <path d="M32 8v2m0 28v2M16 24h2m28 0h2"/>
    <path fill="#a6dcff" d="M43 13l-6 16-16 6 6-16Z"/>
    <path fill="#286597" d="M43 13 27 19l10 10Z"/>
    <circle cx="32" cy="24" r="2" fill="white"/>`,
  practice:`<path fill="#a6dcff" d="M16 21v12q16 11 32 0V21"/>
    <path fill="#fff" d="M7 18 32 7l25 11-25 11Z"/>
    <path d="M32 18 53 21v11m-2 4 2-4 2 4"/>
    <circle cx="32" cy="18" r="2" fill="#286597"/>`,
  internship:`<path d="M24 16V9q0-2 2-2h12q2 0 2 2v7"/>
    <rect x="10" y="14" width="44" height="26" rx="4" fill="#fff"/>
    <path fill="#a6dcff" d="M10 18q0-4 4-4h36q4 0 4 4v6q-22 8-44 0Z"/>
    <rect x="29" y="25" width="6" height="7" rx="1" fill="#286597"/>`,
  switch:`<path fill="#fff" d="M29 40V27L16 14l-5 5V6h13l-4 4 15 15v15Z"/>
    <path fill="#a6dcff" d="M29 40V25l15-15-4-4h13v13l-5-5-13 13v13Z"/>
    <path d="M22 40h20"/>`,
  graduate:`<rect x="13" y="7" width="25" height="34" rx="2" fill="#fff"/>
    <path d="M19 14h3m7 0h3m-13 6h3m7 0h3m-13 6h3m7 0h3M22 41v-9h7v9"/>
    <path fill="#a6dcff" d="M38 17h12v24H38Z"/>
    <path d="M44 23v2m0 6v2M9 41h46"/>`,
  sponsorship:`<circle cx="30" cy="23" r="18" fill="#fff"/>
    <ellipse cx="30" cy="23" rx="8" ry="18"/>
    <path d="M15 14q15 5 30 0M15 32q15-5 30 0M12 23h36"/>
    <circle cx="45" cy="33" r="10" fill="#a6dcff"/>
    <path d="m40 33 3 3 6-6"/>`,
  applications:`<path fill="#fff" d="M17 5h21l9 9v28H17Z"/>
    <path fill="#a6dcff" d="M38 5v9h9Z"/>
    <path d="M23 14h8m-8 6h17m-17 6h10m-10 6h6"/>
    <circle cx="44" cy="33" r="10" fill="#a6dcff"/>
    <path d="m39 33 3 3 6-6"/>`,
  interview:`<path fill="#a6dcff" d="M25 16h25q5 0 5 5v11q0 5-5 5h-2v6l-9-6H25q-5 0-5-5V21q0-5 5-5Z"/>
    <path fill="#fff" d="M14 6h25q5 0 5 5v12q0 5-5 5H24l-9 7v-7h-1q-5 0-5-5V11q0-5 5-5Z"/>
    <path d="M18 15h17m-17 6h11"/>`
};

export function startHere(){
  return `<hs-start class="sj-start">
    <button type="button" class="sj-launcher" aria-controls="sj-chat" aria-expanded="false" aria-label="Open career guide" title="Open career guide">${avatar}</button>
    <section class="sj-chat" id="sj-chat" aria-label="Career guide" hidden>
      <div class="sj-head">${avatar}<div><strong>Hissy</strong><span>Career guide</span></div>
        <button type="button" class="sj-sound" aria-label="Guide sound" aria-pressed="true"></button>
        <button type="button" class="sj-minimise" aria-label="Minimise career guide" title="Minimise">${svg('M5 12h14')}</button>
      </div>
      <p id="sj-question" aria-live="polite">${groups[0][1]}</p>
      <div class="sj-groups" role="group" aria-label="Choose a stage">
        ${groups.map(([name],i)=>`<button type="button" data-group="${i}" aria-pressed="${!i}" aria-controls="sj-options-${i}">${name}</button>`).join('')}
      </div>
      ${groups.map(([name,,items],i)=>`<div class="sj-choices" id="sj-options-${i}" role="group" aria-label="${name}" ${i?'hidden':''}>
        ${items.map(([key,label,art,hint])=>`<button type="button" data-action="journey-start" data-intent="${key}" title="${hint}">
          <img src="/hissy/${art}.svg" alt="" width="64" height="48">
          <svg viewBox="0 0 64 48" aria-hidden="true" fill="none" stroke="#214668" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${standardArt[key]}</svg>
          <strong>${label}</strong>
          <span>${hint}</span></button>`).join('')}
      </div>`).join('')}
    </section>
  </hs-start>`;
}

// One short, locally synthesised bubble pop with a breathy tail. If autoplay
// is blocked, wait for a trusted interaction. Never queue sounds on navigation.
let audio;
function pop(){
  const ctx=audio,rate=ctx.sampleRate;
  const buffer=ctx.createBuffer(1,Math.floor(rate*.24),rate);
  const samples=buffer.getChannelData(0);
  let phase=0,previous=0;
  for(let i=0;i<samples.length;i++){
    const t=i/rate,noise=Math.random()-.5;
    phase+=2*Math.PI*(400+780*(1-Math.exp(-t*22)))/rate;
    samples[i]=.14*Math.sin(phase)*Math.min(1,t*250)*Math.exp(-t*29)
      +.024*(noise-previous)*Math.sin(Math.PI*t/.24)**2;
    previous=noise;
  }
  const source=ctx.createBufferSource();
  source.buffer=buffer;
  source.connect(ctx.destination);
  source.start();
}
function read(key,tab=false){
  try{return (tab?sessionStorage:localStorage).getItem(key)==='1'}catch{return false}
}
function save(key,value,tab=false){
  try{
    const store=tab?sessionStorage:localStorage;
    if(value)store.setItem(key,'1');else store.removeItem(key);
  }catch{} // Browsing still works with storage disabled.
}

let mounted;
export function removeGuide(){
  mounted?.remove();
  mounted=null;
}

// Mount beside the replaceable page tree. Account changes get a fresh guide.
export function mountGuide(anchor,owner,onChoice){
  if(mounted?.owner===owner&&mounted.host.isConnected)return mounted.open;
  removeGuide();
  anchor.insertAdjacentHTML('afterend',startHere());
  const host=anchor.nextElementSibling;
  const get=s=>host.querySelector(s);
  const panel=get('.sj-chat'),launch=get('.sj-launcher'),sound=get('.sj-sound');
  const minimised='hs-guide-minimised:'+owner,quiet='hs-guide-muted',played='hs-guide-heard';
  let muted=read(quiet),waiting;
  function cancel(){
    waiting?.abort();
    waiting=null;
  }
  function greet(){
    cancel();
    if(muted||panel.hidden||!window.AudioContext)return;
    const attempt=()=>{
      try{
        audio??=new AudioContext();
        if(audio.state==='running'){
          cancel();
          pop();
          save(played,true,true);
        }else if(!waiting){
          waiting=new AbortController();
          const options={signal:waiting.signal};
          const retry=e=>{
            if(e.isTrusted&&!e.composedPath().includes(sound)&&!e.composedPath().includes(get('.sj-minimise'))){
              audio.resume().catch(()=>{});
            }
          };
          audio.addEventListener('statechange',attempt,options);
          document.addEventListener('click',retry,options);
          document.addEventListener('keydown',retry,options);
          if(navigator.userActivation?.isActive)audio.resume().catch(()=>{});
        }
      }catch{cancel()}
    };
    attempt();
  }
  function updateSound(){
    sound.setAttribute('aria-pressed',String(!muted));
    sound.title=muted?'Turn sound on':'Mute sound';
    sound.innerHTML=svg('M3 9h4l5-4v14l-5-4H3Z '+(muted?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8m3-11q7 7 0 14'));
  }
  function show(open,manual=false){
    panel.hidden=!open;
    launch.hidden=open;
    host.toggleAttribute('data-open',open);
    launch.setAttribute('aria-expanded',String(open));
    if(manual){
      save(minimised,!open);
      (open?get('.sj-groups [aria-pressed=true]'):launch).focus({preventScroll:true});
    }
    if(!open)cancel();
    else if(manual||!read(played,true))greet();
  }
  function open(){
    if(panel.hidden)show(true,true);
    else get('.sj-groups [aria-pressed=true]').focus({preventScroll:true});
  }
  host.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button===launch)return open();
    if(button===sound){
      muted=!muted;
      save(quiet,muted);
      updateSound();
      return muted?cancel():greet();
    }
    if(button.matches('.sj-minimise'))return show(false,true);
    if(button.hasAttribute('data-group')){
      const index=Number(button.dataset.group);
      get('#sj-question').textContent=groups[index][1];
      host.querySelectorAll('[data-group]').forEach((tab,i)=>{
        tab.setAttribute('aria-pressed',String(i===index));
        get('#sj-options-'+i).hidden=i!==index;
      });
    }
    if(button.dataset.intent){
      get('[aria-current]')?.removeAttribute('aria-current');
      button.setAttribute('aria-current','true');
      onChoice?.(button.dataset.intent);
    }
  });
  mounted={owner,host,open,remove(){cancel();host.remove()}};
  updateSound();
  show(!read(minimised));
  return open;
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
