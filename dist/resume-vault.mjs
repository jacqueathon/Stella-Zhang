import {normalizePackages,resumeLimit} from './company-package.mjs';


// Feature remains OFF until staging RLS, privacy notice and actual account tests pass.
export const resumeVaultEnabled=false;
const empty=()=>({resumeText:'',packages:{}});
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,40}$/.test(id);
export function resumeSnapshot(state){
  const packages={};
  for(const [id,p] of Object.entries(normalizePackages(state?.companies))){
    if(p.roles.length||Object.keys(p.resumes).length)packages[id]={roles:p.roles,resumes:p.resumes};
  }
  return {resumeText:typeof state?.resumeText==='string'?state.resumeText.slice(0,resumeLimit):'',packages};
}
export function validatedVault(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||!value.packages||typeof value.packages!=='object'||Array.isArray(value.packages)||typeof value.resumeText!=='string')
    throw Error('Invalid cloud resume record');
  const normal=resumeSnapshot({resumeText:value.resumeText,companies:value.packages});
  if(!same(value,normal)||!Object.keys(value.packages).every(validId)||new TextEncoder().encode(JSON.stringify(normal)).length>500000)
    throw Error('Invalid cloud resume record');
  return normal;
}
export function applyVault(state,vault){
  const next=validatedVault(vault);
  state.resumeText=next.resumeText;
  const companies={...state.companies};
  for(const id of new Set([...Object.keys(companies),...Object.keys(next.packages)])){
    // Preserve existing local contacts and network-gate state exactly.
    const old=companies[id]||{};
    companies[id]={...old,roles:next.packages[id]?.roles||[],resumes:next.packages[id]?.resumes||{}};
  }
  state.companies=companies;
}
export function decideVault(local,remote,baseline,choice){
  if(same(local,remote))return local;
  if(choice==='device')return local;
  if(choice==='cloud')return remote;
  if(baseline!=null){
    if(same(local,baseline))return remote;
    if(same(remote,baseline))return local;
  }else{
    if(same(local,empty()))return remote;
    if(same(remote,empty()))return local;
  }
  throw Error('conflict');
}
// Isolated owner-bound transfer. On uncaptured device only read cloud; never upload
// old local-only resumes without saving with the visible account-sync notice.
export async function exchangeVault({id,store,request,active,allowUpload=false,choice}){
  const before=await store.checkpoint(id,null);
  if(!active())return;
  const metadata=before.resumeVault||{},local=validatedVault(resumeSnapshot(before.state));
  const row=await request({read:true});
  if(!active())return;
  if(row!==null&&(!Number.isSafeInteger(row.revision)||row.revision<1))throw Error('Invalid revision');
  const remote=row?validatedVault(row.payload):empty();
  if(metadata.revision&&(!row||row.revision<metadata.revision))throw Error('Remote reset needs review');
  let merged;
  try { merged=decideVault(local,remote,metadata.baseline??null,choice); }
  catch (error) { 
    if(error.message==='conflict'&&active()) await store.checkpoint(id,before.revision,record=>{
      if(!active())throw Error('Account changed');
      record.resumeVault={...record.resumeVault,conflictRecovery:{local,remote}};
      return record;
    });
    throw error;
  }
  const upload=!same(merged,remote);
  // Read-only until the user explicitly saves after the new disclosure.
  if(upload&&!allowUpload&&!metadata.enabled)return {pending:true};
  if(!active())return;
  // Preserve both copies locally before any transfer or replacement.
  const checkpoint=await store.checkpoint(id,before.revision,record=>{
    if(!active())throw Error('Account changed');
    record.resumeVault={...record.resumeVault,originalLocal:record.resumeVault?.originalLocal??local,
      originalCloud:record.resumeVault?.originalCloud??remote, ...(choice?{conflictRecovery:{local,remote}}:{}),enabled:metadata.enabled||allowUpload};
    return record;
  });
  let revision=row?.revision||0;
  if(upload){
    if(!active())return;
    const result=await request({expected:revision,payload:merged});
    if(result?.revision!==revision+1)throw Error('Cloud changed; retry');
    revision=result.revision;
  }
  if(!active())return;
  await store.checkpoint(id,checkpoint.revision,record=>{
    if(!active())throw Error('Account changed');
    applyVault(record.state,merged);
    Object.assign(record.resumeVault,{baseline:merged,revision});
    return record;
  });
  return {changed:!same(local,merged),pending:false};
}
export function createResumeVault({id,store,request,active,refresh}){
  let stopped=false,status='Checking account résumé storage…',running=false,queued=false,allowQueued=false,conflict=false;
  const valid=()=>!stopped&&active();
  const panel=()=> '<p>Resume text and posting versions sync privately with your signed-in account when saved. No external AI is used. Existing local copies are not uploaded until you save or choose Sync.</p><p role="status">'+status+'</p><button type="button" class="text-button" data-resume-vault="sync">Sync résumés now</button>'+(conflict?'<button type="button" class="text-button" data-resume-vault="device">Keep device copy</button> <button type="button" class="text-button" data-resume-vault="cloud">Keep cloud copy</button>':'');
  const show=text=>{status=text; if(valid())for(const el of document.querySelectorAll('[data-resume-vault-panel]'))el.innerHTML=panel();};
  async function run(allowUpload=false,choice){
    if(!valid())return;
    if(running){queued=true;allowQueued ||= allowUpload;return;}
    if(document.querySelector('dialog[open]')&&!choice)return;
    running=true;
    try{
      await navigator.locks.request('resume-vault:'+id,async()=>{
        if(!valid())return;
        const result=await exchangeVault({id,store,request,active:valid,allowUpload,choice});
        if(!valid()||!result)return;
        conflict=false; show(result.pending?'Existing device résumé remains local until you save or choose Sync.':'Account résumé storage is up to date.');
        if(result.changed)refresh();
      });
    }catch(err){conflict=err?.message==='conflict';show(conflict?'Different résumé copies found. No copy has been changed. Select a version only after reviewing your copies.':'Résumé sync incomplete. Your device copy is unchanged; retry later.');}
    finally{running=false;if(queued&&valid()){queued=false;const permission=allowQueued;allowQueued=false;void run(permission);}}
  }
  const click=e=>{
    const button=e.target.closest('[data-resume-vault]');if(!button||!valid())return;
    const action=button.dataset.resumeVault;
    if(action==='sync')return void run(true);
    if(['device','cloud'].includes(action)&&confirm('Use the '+action+' résumé copy? The current device and cloud snapshots will be retained on this device for recovery.'))void run(true,action);
  };
  const poll=()=>{if(valid()&&!document.hidden&&!document.activeElement?.matches('input,textarea,select,[contenteditable]'))void run();};
  document.addEventListener('click',click);
  window.addEventListener('online',poll);window.addEventListener('focus',poll);
  const interval=setInterval(poll,60000);
  return {panel,save:()=>run(true),resume:()=>run(),stop(){stopped=true;clearInterval(interval);document.removeEventListener('click',click);window.removeEventListener('online',poll);window.removeEventListener('focus',poll);}};
}
