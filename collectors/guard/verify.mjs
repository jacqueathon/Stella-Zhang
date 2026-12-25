import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

export function endpoint(provider,token,offset){
  if(!/^[a-z0-9][a-z0-9._-]{0,120}$/i.test(token))throw Error('invalid token');
  switch(provider){
    case 'greenhouse':return 'https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs';
    case 'ashby':return 'https://api.ashbyhq.com/posting-api/job-board/'+token;
    case 'lever':return 'https://api.lever.co/v0/postings/'+token+'?mode=json&limit=100&skip='+offset;
    case 'smartrecruiters':return 'https://api.smartrecruiters.com/v1/companies/'+token+'/postings?country=us&limit=100&offset='+offset;
    default:throw Error('unsupported board');
  }
}

async function readBoard(url){
  await wait(1100);
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(14000),headers:{Accept:'application/json'}});
  if(!res.ok){
    const after=res.headers.get('retry-after')||'';
    const delay=/^[0-9]+$/.test(after)?Number(after):Math.ceil((Date.parse(after)-Date.now())/1000);
    throw Object.assign(Error('unavailable'),{limited:res.status===429,retry:Math.max(0,Math.min(31536000,delay||0))});
  }
  return res.json();
}

// A rejection, partial page or mismatch provides no evidence of absence.
export async function probe({id,provider,token,targets},read=readBoard){
  const ids=new Set();
  let expected;
  try {
    for(let page=0;page<50;page++){
      const data=await read(endpoint(provider,token,ids.size));
      const rows=provider==='lever'?data:provider==='smartrecruiters'?data.content:data.jobs;
      const total=provider==='smartrecruiters'?data.totalFound:data.meta?.total;
      if(!Array.isArray(rows)||ids.size+rows.length>=5000||
          (provider==='smartrecruiters'&&!Number.isSafeInteger(total))||
          (total!=null&&(!Number.isSafeInteger(total)||total<0||expected!=null&&expected!==total)))break;
      expected=total;
      for(const row of rows){
        const key=String(row.id??'');
        if(!/^[a-z0-9_-]+$/i.test(key)||ids.has(key)||!String(row.title||row.text||row.name||'').trim())
          return {id,outcome:'incomplete'};
        ids.add(key);
      }
      if(provider==='lever'&&rows.length===100)continue;
      if(provider==='smartrecruiters'&&rows.length&&ids.size<total)continue;
      if(!ids.size||expected!=null&&expected!==ids.size||data.more===true||data.next)break;
      const checks=Object.fromEntries(Object.entries(targets).map(([job,external])=>
        [job,{external,present:ids.has(external)}]));
      return {id,outcome:'complete',size:ids.size,checks};
    }
    return {id,outcome:'incomplete'};
  }catch(e){return {id,outcome:e.limited?'limited':'failed',retry:e.retry||0};}
}

export function alerts(health,growth,now=Date.now()){
  const warnings=[];
  if(!health||!(now-Date.parse(health.checked)<2*3600000))warnings.push('Guard heartbeat missing');
  if(health?.missing_heartbeat)warnings.push('Collector heartbeat missing');
  if(health?.stuck_runs)warnings.push('Collector stuck');
  if(health?.missed_workday)warnings.push('Workday retry overdue');
  if(growth>25*1024*1024)warnings.push('Database growth exceeded 25 MiB in a day');
  return warnings;
}

async function run(){
  const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=process.env;
  if(!key||!/^https:\/\/ifjnbaphheuhunpvyqvk\.supabase\.co\/?$/.test(url))throw Error('configuration');
  async function rpc(p_result=null){
    const headers={apikey:key,'Content-Type':'application/json'};
    if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
    const r=await fetch(new URL('/rest/v1/rpc/hs_guard_check',url),{method:'POST',headers,
      body:JSON.stringify({p_result}),redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('Guard unavailable');
    return r.json();
  }
  const {boards,health,growth_24h}=await rpc();
  const issues=alerts(health,growth_24h);
  if(health?.failed_24h)console.log('::warning::Recent collector failures. Check private health report.');
  if(health?.coverage_gaps)console.log('::warning::Incomplete run coverage. Zero local selections may have no run record.');
  const outcomes={};
  const started=Date.now();
  for(const board of boards){
    if(Date.now()-started>480000){issues.push('Verification time budget reached');break;}
    const result=await probe(board);
    const status=process.env.RECORD==='true'?await rpc(result):result.outcome;
    outcomes[status]=(outcomes[status]||0)+1;
  }
  console.log('Board outcomes',JSON.stringify(outcomes));
  if(outcomes.failed||outcomes.limited||outcomes.incomplete)console.log('::warning::Some boards need recovery. No closures inferred from those checks.');
  if(boards.length&&!outcomes.complete&&!outcomes.cooldown)issues.push('No complete board responses');
  for(const issue of issues)console.log('::error::'+issue);
  if(issues.length)process.exitCode=1;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  run().catch(()=>{console.error('::error::Guard unavailable. Check configuration and private database logs.');process.exitCode=1;});
