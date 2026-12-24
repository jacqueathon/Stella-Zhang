// Private account data; existing career-progress sync is the sole writer of event dossiers.
// No matching inputs, profile preferences, contacts, tasks or automation data are written here.
import {resumeSnapshot,validatedVault,applyVault} from './resume-vault.mjs';
import {normalizeStyle} from './career-style.mjs';
import {escapeHtml as esc} from './core.mjs';

export const careerVaultEnabled=true;
const empty=()=>({resumeText:'',packages:{},style:null});
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'
  ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
export const equalCareer=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export const careerSnapshot=state=>({...resumeSnapshot(state),style:normalizeStyle(state?.style)});
export function validateCareer(x){
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).sort().join(',')!=='packages,resumeText,style')
    throw Error('Invalid career record');
  const resumes=validatedVault({resumeText:x.resumeText,packages:x.packages});
  const style=normalizeStyle(x.style);
  const y={...resumes,style};
  if(!equalCareer(x,y)||new TextEncoder().encode(JSON.stringify(y)).length>500000)throw Error('Invalid career record');
  return y;
}
export function applyCareer(state,payload){
  const value=validateCareer(payload);
  applyVault(state,{resumeText:value.resumeText,packages:value.packages});
  state.style=value.style;
}
// Three independent groups; an absent value is a deletion only after a baseline.
// Different initial nonempty copies or conflicting edits require explicit review.
export function reconcileCareer(base,local,remote,choose){
  const out={};
  for(const key of ['resumeText','packages','style']){
    const a=base?.[key]??empty()[key],b=local[key],c=remote[key];
    if(equalCareer(b,c)||equalCareer(a,c))out[key]=b;
    else if(equalCareer(a,b))out[key]=c;
    else {
      const choice=choose?.(key);
      if(choice!=='device'&&choice!=='cloud')throw Error('conflict');
      out[key]=choice==='device'?b:c;
    }
  }
  return validateCareer(out);
}
export async function prepareCareer({id,store,active,action='check'}){
  const before=await store.checkpoint(id,null);
  if(!active())return;
  const meta=before.careerVault||{};
  if(typeof meta.enabled==='boolean'&&!['start','pause'].includes(action))return before;
  return store.checkpoint(id,before.revision,record=>{
    if(!active())throw Error('Account changed');
    record.careerVault={...record.careerVault,enabled:action!=='pause',
      originalLocal:record.careerVault?.originalLocal??careerSnapshot(record.state)};
    return record;
  });
}
export async function exchangeCareer({id,store,request,active,choose,canApply=()=>true}){
  const before=await store.checkpoint(id,null);
  if(!active()||!before.careerVault?.enabled)return;
  const meta=before.careerVault,local=validateCareer(careerSnapshot(before.state));
  const row=await request({read:true});
  if(!active())return;
  if(row!==null&&(!Number.isSafeInteger(row.revision)||row.revision<1))throw Error('Invalid revision');
  const remote=row?validateCareer(row.payload):empty();
  if(meta.version&&(!row||row.revision<meta.version))throw Error('Cloud reset needs review');
  // Preserve a current copy of each conflicting document before prompting.
  let merged, checkpoint=before;
  try{merged=reconcileCareer(meta.baseline,local,remote);}
  catch(error){
    if(error.message!=='conflict'||!active())throw error;
    checkpoint=await store.checkpoint(id,before.revision,record=>{
      if(!active())throw Error('Account changed');
      record.careerVault.conflictRecovery={local,remote};
      return record;
    });
    if(!choose)throw error;
    merged=reconcileCareer(meta.baseline,local,remote,choose);
  }
  if(!active()||(!equalCareer(local,merged)&&!canApply()))return;
  // Persist a recovery copy before first upload or any replacement.
  if(!meta.originalCloud){
    checkpoint=await store.checkpoint(id,checkpoint.revision,record=>{
      if(!active())throw Error('Account changed');
      record.careerVault.originalCloud=remote;
      return record;
    });
  }
  let version=row?.revision||0;
  if(!equalCareer(merged,remote)){
    if(!active())return;
    const result=await request({expected:version,payload:merged});
    if(result?.revision!==version+1)throw Error('Cloud changed; retry');
    version=result.revision;
  }
  if(!active())return;
  const changed=!equalCareer(local,merged);
  if(changed||meta.version!==version||!equalCareer(meta.baseline,merged)){
    await store.checkpoint(id,checkpoint.revision,record=>{
      if(!active()||(changed&&!canApply()))throw Error('Account or editor changed');
      // Do not rewrite unrelated local fields or normalise unchanged documents.
      if(changed){
        if(!equalCareer(local.resumeText,merged.resumeText)||!equalCareer(local.packages,merged.packages))
          applyVault(record.state,{resumeText:merged.resumeText,packages:merged.packages});
        if(!equalCareer(local.style,merged.style))record.state.style=merged.style;
      }
      Object.assign(record.careerVault,{baseline:merged,version});
      return record;
    });
  }
  return {changed,version};
}
const labels={resumeText:'Original résumé',packages:'Customised résumés and their postings',style:'Career questionnaire'};
export function createCareerVault({id,store,request,active,refresh}){
  let stopped=false,enabled=null,conflict=false,status='Checking private career sync…',timer,running=false,queued=false;
  const valid=()=>!stopped&&active();
  const button=(action,label)=>'<button type="button" class="text-button" data-career-vault="'+action+'">'+label+'</button>';
  const panel=()=>'<span>Résumé text and career questionnaire sync to your private account by default. </span><span role="status">'+esc(status)+'</span> '+(enabled===false?button('start','Resume private career sync'):button('sync',conflict?'Review conflicting copies':'Sync career data now')+' '+button('pause','Pause private career sync'))+' '+button('backup','Download recovery copies');
  const show=text=>{status=text;if(valid())for(const el of document.querySelectorAll('[data-resume-vault-panel],[data-career-vault-panel]'))el.innerHTML=panel();};
  const openEditor=()=>document.querySelector('dialog[open]')||(document.activeElement?.closest('#dashboard')&&document.activeElement.matches('textarea,input,select,[contenteditable]'));
  async function run(action='auto'){
    if(!valid())return;
    if(action==='auto'&&document.hidden)return;
    if(running){if(action==='auto')queued=true;return;}
    running=true;
    try{
      await navigator.locks.request('career-vault:'+id,async()=>{
        if(!valid())return;
        if(action==='backup'){
          const record=await store.checkpoint(id,null);
          if(!valid())return;
          const meta=record.careerVault||{};
          const data={device:careerSnapshot(record.state),originalDevice:meta.originalLocal,originalCloud:meta.originalCloud,conflict:meta.conflictRecovery};
          const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
          const link=document.createElement('a');link.href=url;link.download='hydra-private-career-recovery.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);return;
        }
        const local=await prepareCareer({id,store,active:valid,action});
        if(!local||!valid())return;
        enabled=!!local.careerVault?.enabled;
        if(!enabled){show('Private career sync paused on this device');return;}
        if(conflict&&action==='auto')return;
        const choose=action==='sync'?key=>{
          const value=prompt(labels[key]+' has different device and cloud copies. Download the recovery copies first if needed. Enter 1 to keep this device, 2 to keep cloud, or Cancel to leave both unchanged.');
          return value==='1'?'device':value==='2'?'cloud':undefined;
        }:undefined;
        const result=await exchangeCareer({id,store,request,active:valid,canApply:()=>!openEditor(),choose});
        if(!result||!valid())return;
        conflict=false;
        if(result.changed)refresh();
        show('Private career data synced · '+new Date().toLocaleTimeString());
      });
    }catch(error){
      conflict=error?.message==='conflict';
      show(conflict?'Different copies found. Neither was replaced. Review or download recovery copies.':'Private career sync incomplete. Device data retained; retry when connected.');
    }finally{running=false;if(queued&&valid()){queued=false;schedule();}}
  }
  function schedule(){
    if(!valid())return;
    clearTimeout(timer);timer=setTimeout(()=>void run(),750);
  }
  const click=e=>{const button=e.target.closest?.('[data-career-vault]');if(button&&valid())void run(button.dataset.careerVault);};
  const poll=()=>void run();
  document.addEventListener('click',click);document.addEventListener('close',schedule,true);
  window.addEventListener('online',poll);window.addEventListener('focus',poll);
  const interval=setInterval(poll,60000);
  return {panel,schedule,save:schedule,resume:()=>run('check'),stop(){
    stopped=true;clearTimeout(timer);clearInterval(interval);document.removeEventListener('click',click);
    document.removeEventListener('close',schedule,true);window.removeEventListener('online',poll);window.removeEventListener('focus',poll);
  }};
}
