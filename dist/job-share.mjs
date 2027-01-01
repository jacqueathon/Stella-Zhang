import {escapeHtml as esc} from './core.mjs';

// Reversible public board IDs. The two Greenhouse hosts and optional gh_jid
// must survive exactly because the public catalogue looks up the posting URL.
const boards={
  gh:'boards.greenhouse.io',greenhouse:'job-boards.greenhouse.io',
  lever:'jobs.lever.co',ashby:'jobs.ashbyhq.com',smart:'jobs.smartrecruiters.com',
  airbnb:'careers.airbnb.com',sofi:'www.sofi.com',sofiRoot:'sofi.com'
};
const boardKey=new Map(Object.entries(boards).map(([key,host])=>[host,key]));
const workday=/^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/;
const archiveId=/^[\w-]{1,120}$/;

export function jobHash(job){
  if(job.archive)return archiveId.test(job.id||'')?'#job/archive/'+job.id:'';
  let url;
  try{url=new URL(job.url)}catch{return ''}
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.href.length>2048)return '';
  const key=boardKey.get(url.hostname);
  let path=url.pathname;
  if(!key){
    return workday.test(url.hostname)&&/^\/(en-US\/)?[\w-]+\/job\/.+/.test(path)
      ?'#job/workday/'+url.hostname+path:'';
  }
  if(key==='gh'||key==='greenhouse'){
    if(!/^\/[\w.-]+\/jobs\/\d+\/?$/.test(path))return '';
    path=path.replace('/jobs/','/');
  }else if(key==='airbnb'){
    if(!/^\/positions\/\d+\/?$/.test(path))return '';
  }else if(key==='sofi'||key==='sofiRoot'){
    if(!/^\/careers\/job\/\d+\/?$/.test(path))return '';
  }else if(!/^\/[\w.-]+\/[\w-]+\/?$/.test(path))return '';
  // Match the public feed's sanitisation. Do not include tracking, signed
  // parameters, fragments or other data from saved links.
  const ids=url.searchParams.getAll('gh_jid');
  if(ids.length&&(ids.length!==1||ids[0]!==path.match(/\/(\d+)\/?$/)?.[1]))return '';
  const suffix=/^\?gh_jid=\d+$/.test(url.search)?url.search:'';
  return '#job/'+key+path+suffix;
}

export function readSharedJob(hash){
  if(!hash.startsWith('#job/'))return null;
  const invalid={from:'jobs',url:''};
  const [,key,...parts]=hash.split('/');
  if(key==='archive')return parts.length===1&&archiveId.test(parts[0])?{...invalid,archive:parts[0]}:invalid;
  if(key==='workday'){
    if(!workday.test(parts[0]))return invalid;
  }else{
    if(!Object.hasOwn(boards,key))return invalid;
    if(key==='gh'||key==='greenhouse')parts.splice(1,0,'jobs');
    parts.unshift(boards[key]);
  }
  const url='https://'+parts.join('/');
  return jobHash({url})===hash?{from:'jobs',url,shared:true}:invalid;
}

export function shareButton(job,cls=''){
  const hash=jobHash(job);
  if(!hash)return '';
  return `<button type="button" class="${cls}" data-share-job="${esc(hash)}" title="Share this HydraStack job">
    <svg class="icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/></svg>
    <span aria-live="polite">Share</span></button>`;
}

export async function shareJob(url,device=navigator){
  if(device.share){
    try{
      await device.share({title:'Job on HydraStack',url});
      return 'shared';
    }catch(error){
      if(error?.name==='AbortError')return 'cancelled';
    }
  }
  try{
    await device.clipboard.writeText(url);
    return 'copied';
  }catch{return 'manual'}
}

export function installJobSharing(root){
  root.addEventListener('click',async event=>{
    const button=event.target.closest?.('button[data-share-job]');
    if(!button?.dataset?.shareJob||button.hasAttribute('aria-busy'))return;
    const url=new URL('/'+button.dataset.shareJob,location.origin).href;
    button.setAttribute('aria-busy','true');
    const result=await shareJob(url);
    button.removeAttribute('aria-busy');
    if(result==='manual')window.prompt('Copy this HydraStack job link',url);
    if(result==='copied'){
      const label=button.querySelector('span');
      label.textContent='Copied!';
      setTimeout(()=>{label.textContent='Share'},2200);
    }
  });
}

// Change only the address shown while a signed-in reader is open. Keep
// the existing history entry and restore the exact account URL on close.
let restore;
export function clearJobAddress(){restore?.()}
export function showJobAddress(button){
  clearJobAddress();
  if(!button||!['/account','/account/'].includes(location.pathname))return;
  const original=location.href;
  const address=new URL('/'+button.dataset.shareJob,location.origin).href;
  try{history.replaceState(history.state,'',address)}catch{return}
  const close=()=>{
    if(restore!==close)return;
    restore=undefined;
    if(location.href===address){
      try{history.replaceState(history.state,'',original)}catch{}
    }
  };
  restore=close;
  return close;
}
