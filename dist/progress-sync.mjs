import {readProgress,exportWorkspace} from './workspace-backup.mjs';
import {escapeHtml as esc} from './core.mjs';

const empty=()=>({leads:{},tasks:[],meetings:[],drafts:{},contacts:[],customEvents:[]});
function canonical(x){
  if(Array.isArray(x))return x.map(canonical);
  if(!x||typeof x!=='object')return x;
  return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
}
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function checked(state){
  const safe=readProgress(state);
  for(const key of Object.keys(safe)){
    if(!equal(safe[key],state[key]??empty()[key]))throw Error('Unexpected progress fields');
  }
  return safe;
}
const asMap=list=>Object.fromEntries(list.map(x=>[x.id,x]));
const keys=(...objects)=>new Set(objects.flatMap(o=>Object.keys(o)));

// Three-way reconciliation. Absence is a deletion only against a known baseline.
export function reconcile(base,local,remote,choose=()=>{throw Error('Review required');}){
  function merge(a,b,c,path,depth){
    if(equal(b,c)||equal(a,c))return b;
    if(equal(a,b))return c;
    if(depth && b && c && typeof b==='object' && typeof c==='object'){
      const out={};
      for(const key of keys(b,c,a||{})){
        const value=merge(a?.[key],b[key],c[key],[...path,key],depth-1);
        if(value!==undefined)out[key]=value;
      }
      return out;
    }
    if(path[0]==='leads'&&path[2]==='savedAt'&&a===undefined)return b<c?b:c;
    return choose(path,b,c);
  }
  const out=empty();
  for(const group of Object.keys(out)){
    const list=Array.isArray(out[group]);
    const [a,b,c]=[base,local,remote].map(x=>list?asMap(x[group]):x[group]);
    const result=merge(a,b,c,[group],['contacts','customEvents'].includes(group)?1:2);
    out[group]=list?Object.values(result):result;
  }
  return checked(out);
}

export async function exchange({id,store,request,active,choose}){
  const local=await store.checkpoint(id,null);
  if(!local.sync?.enabled||!active())return;
  const here=checked(local.state);
  const row=await request({});
  if(!active())return;
  if(!Number.isSafeInteger(row.revision)||row.revision<0||row.revision<(local.sync.version||0))throw Error('Invalid revision');
  const there=row.revision?checked(row.progress):empty();
  const merged=reconcile(local.sync.base||empty(),here,there,choose);
  if(!active())return;
  let version=row.revision;
  if(!equal(merged,there)){
    const saved=await request({p_expected:version,p_progress:merged});
    if(saved.conflict || saved.revision!==version+1)throw Error('Retry');
    version=saved.revision;
  }
  if(!active())return;
  if(!equal(here,merged)||local.sync.version!==version||!equal(local.sync.base,merged)){
    await store.checkpoint(id,local.revision,record=>{
      if(!active())throw Error('Account changed');
      Object.assign(record.state,merged);
      Object.assign(record.sync,{base:merged,version});
      return record;
    });
  }
  return {changed:!equal(here,merged),version};
}

// A fresh signed-in device syncs by default. Retain an explicit pause (including
// one created by restore) and save the recovery copy before any remote request.
export async function prepareProgressSync({id,store,local,active,action='check'}){
  const needsDefault=typeof local.sync?.enabled!=='boolean';
  const changing=action==='start'||action==='pause';
  if(!active()||(!needsDefault&&!changing))return local;
  return store.checkpoint(id,local.revision,record=>{
    if(!active())throw Error('Account changed');
    record.sync??={};
    record.sync.original??=exportWorkspace(record.state);
    record.sync.enabled=action!=='pause';
    return record;
  });
}

export function progressSync({id,store,request,active,refresh}){
  let stopped=false,timer,review=false,status='Checking cloud sync…',enabled=null,backup=false;
  const valid=()=>!stopped&&active();
  const button=(action,label)=>'<button type="button" class="text-button" data-sync="'+action+'">'+label+'</button>';
  function panel(){
    return '<span role="status">'+esc(status)+'</span> '+(enabled?
      button('sync',review?'Review changes':'Sync now')+' '+button('pause','Pause on this device'):
      enabled===false?button('start','Resume cloud sync'):button('sync','Retry sync'))+(backup?' '+button('backup','Download original progress'):'');
  }
  function show(message){
    status=message;
    if(valid())for(const el of document.querySelectorAll('[data-sync-panel]'))el.innerHTML=panel();
  }
  function schedule(){
    if(!valid())return;
    if(store.isSessionOnly(id))return show('Session only. Export before closing.');
    clearTimeout(timer);
    if(enabled)show('Changes pending');
    timer=setTimeout(()=>run(),900);
  }
  const lock=fn=>navigator.locks.request('career-progress:'+id,fn);
  async function run(action='auto'){
    if(!valid())return;
    if(action==='auto' && (document.hidden||document.querySelector('dialog[open]')))return;
    try{
      await lock(async()=>{
        if(!valid())return;
        let local=await store.checkpoint(id,null);
        if(!valid())return;
        if(action==='backup' && local.sync?.original){
          const url=URL.createObjectURL(new Blob([local.sync.original],{type:'application/json'}));
          const a=document.createElement('a');
          a.href=url;a.download='original-progress.json';a.click();
          setTimeout(()=>URL.revokeObjectURL(url),10000);return;
        }
        local=await prepareProgressSync({id,store,local,active:valid,action});
        if(!valid())return;
        enabled=!!local.sync?.enabled;
        backup=!!local.sync?.original;
        if(!enabled)return show('Cloud sync paused on this device');

        if(review&&action==='auto')return show('Conflicting changes need review');
        review=false;
        const choose=(path,b,c)=>{
          review=true;
          if(action!=='sync')throw Error('Conflict');
          const label=v=>v===undefined?'Removed':JSON.stringify(v);
          const answer=prompt(['Choose which change to keep for '+path.join(' / '),
            '1. This browser: '+label(b),'2. Cloud: '+label(c),
            'Enter 1 or 2. Cancel to leave both copies unchanged.'].join('\n'));
          if(!['1','2'].includes(answer))throw Error('Unresolved');
          return answer==='1'?b:c;
        };
        const result=await exchange({id,store,request,active:()=>valid()&&!document.querySelector('dialog[open]'),choose});
        if(!result||!valid())return;
        review=false;
        if(result.changed)refresh();
        show('Progress synced · '+new Date().toLocaleTimeString());
      });
    }catch{
      show(review?'Conflicting changes need review':store.isSessionOnly(id)?'Storage unavailable. Export before closing.':'Sync incomplete. Check connection or browser storage and retry.');
    }
  }
  const click=e=>{
    const b=e.target.closest('[data-sync]');
    if(b&&valid())void run(b.dataset.sync);
  };
  const resume=()=>run('check');
  const closed=()=>{if(enabled)schedule();};
  const poll=()=>run();
  const interval=setInterval(poll,60000);
  window.addEventListener('online',poll);
  window.addEventListener('focus',poll);
  document.addEventListener('click',click);
  document.addEventListener('close',closed,true);
  return {panel,schedule,resume,stop(){
    stopped=true;clearInterval(interval);clearTimeout(timer);
    window.removeEventListener('online',poll);
    window.removeEventListener('focus',poll);
    document.removeEventListener('click',click);
    document.removeEventListener('close',closed,true);
  }};
}
