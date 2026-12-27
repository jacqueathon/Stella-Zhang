import {createReader} from './job-reading.mjs';

// Only a job id and description digest go to the role reader.
// The already-matched skills stay on the device.
export function roleBeta(client,owner,active) {
  let reader, epoch=0;
  const events=new EventTarget();
  const reset=enabled=>{
    const current=++epoch;
    reader=enabled ? createReader(client,owner,()=>active() && current===epoch,Date.now,'z11_role_beta') : null;
    events.dispatchEvent(new Event('change'));
  };
  const read=(id,description)=>reader?.(id,description) ?? null;
  read.listen=(callback,signal)=>events.addEventListener('change',callback,{signal});
  async function request(name,args) {
    if(!active())throw Error();
    const {data,error}=await client.rpc(name,args).abortSignal(AbortSignal.timeout(5000));
    if(error || !active())throw Error();
    return data;
  }
  return {
    read,
    async status(){
      const state=await request('z11_role_beta',{p_listing_id:null,p_description_sha256:null});
      if(state?.owner!==owner)throw Error();
      reset(state.enrolled===true && state.available===true);
      return state;
    },
    async set(enabled){
      if(!enabled)reset(false);
      const saved=await request('z11_reading_consent',{p_enabled:enabled});
      if(saved!==enabled)throw Error();
      if(enabled)reset(true);
    }
  };
}

export async function mountBeta(root,beta,choose,disposed) {
  if(!beta)return;
  let state;
  try {state=await beta.status()} catch {return}
  if(disposed() || (!state.enrolled && (!state.available || !state.roles?.length)))return;
  const box=document.createElement('section');
  box.className='z-beta';
  box.innerHTML=`<strong>Z2.0ai · Career readings beta</strong>
    <p>Explore selected roles with advice based on the posting. Matching skills are added in your browser. Your résumé is never sent to a model for this beta.</p>
    <button type="button" class="btn outline"></button>
    <label hidden>Explore a reading <select><option value="">Choose a job</option></select></label>
    <small aria-live="polite"></small>`;
  const button=box.querySelector('button'),label=box.querySelector('label');
  const select=box.querySelector('select'),note=box.querySelector('small');
  const roles=state.roles||[];
  for(const role of roles)select.add(new Option(role.employer+' · '+role.title,role.id));
  select.onchange=()=>{
    const role=roles.find(r=>r.id===select.value);
    if(role && state.enrolled)choose(role);
  };
  function show(){
    button.textContent=state.enrolled?'Turn off readings':'Turn on readings';
    label.hidden=!state.enrolled || !roles.length;
    note.textContent=state.enrolled ?
      'Turning off removes saved V11 readings for your account. Other tabs may keep a copy for up to five minutes.' :
      'We save your choice on your account. You can turn it off here at any time.';
  }
  button.onclick=async()=>{
    button.disabled=true;
    try{
      await beta.set(!state.enrolled);
      if(disposed())return;
      state.enrolled=!state.enrolled;
      show();
      if(!state.enrolled && !state.available)box.remove();
    }catch{
      note.textContent='Could not confirm this change. Please reload to check your setting.';
    }finally{button.disabled=false}
  };
  show();
  root.prepend(box);
}
