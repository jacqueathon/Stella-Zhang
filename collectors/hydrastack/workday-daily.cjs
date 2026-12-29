'use strict';
const {setTimeout: sleep} = require('node:timers/promises');
const {plain} = require('./descriptions.cjs');
const {place} = require('./daily-discovery.cjs');
const targets = new Map([
  ['edwards:wd5:EdwardsCareers','Edwards Lifesciences'],
  ['ingrammicro:wd5:IngramMicro','Ingram Micro']
]);
const hubs = ['Irvine','Los Angeles'];
const day = 86400000;
const initial = () => ({hub:0, pages:[0,0], totals:[0,0], pending:[], checked:{}});
function eligible(source) {
  return targets.get(source.board_token) === source.employer_name && targets.has(source.board_token) &&
    source.provider === 'workday' && source.enabled === false &&
    source.validation_status === 'source_pending' && source.region_filter === 'oc_la';
}

function valid(path) {
  return typeof path==='string' && /^\/job\/[\w.-]+\/[\w.-]+$/.test(path) &&
    !path.split('/').some(x=>x==='.' || x==='..');
}

function enqueue(state, data, now) {
  const {total,jobPostings:rows} = data;
  if (!Array.isArray(rows) || rows.length>20 || !Number.isSafeInteger(total) ||
      total<0 || total>5000 || rows.some(r=>!valid(r.externalPath))) throw Error('invalid page');
  const i=state.hub, offset=state.pages[i];
  if (!offset || total) state.totals[i]=total;
  if (!rows.length && state.totals[i]>offset) {
    state.pages[i]=0;
    throw Error('incomplete page');
  }
  const pending=new Set(state.pending);
  for (const {externalPath:path} of rows) {
    if (!state.checked[path] || now-state.checked[path]>=7*day) pending.add(path);
  }
  state.pending=[...pending];
  state.pages[i]=offset+rows.length>=state.totals[i] ? 0 : offset+rows.length;
  state.hub=1-i;
}

function regional(value) {
  if(typeof value!=='string'||!(/\b(CA|California)\b/i.test(value))) return false;
  return value.split(/[,–—-]/).some(part=>place(part.trim()+', CA'));
}

function detail(token,path,data) {
  const d=data?.jobPostingInfo;
  if(!d || !d.jobReqId || !d.title || !valid(path)) throw Error('invalid detail');
  if(d.posted===false || d.canApply===false) return null;
  const locations=[d.location,...(d.additionalLocations||[])].filter(regional);
  if (!locations.length) return null;
  const description=plain(d.jobDescription);
  if(!description) throw Error('missing description');
  const [tenant,shard,site]=token.split(':');
  return {requisition:String(d.jobReqId),title:d.title,description,
    location:[...new Set(locations)].join('; '),employment_type:d.timeType||null,
    source_url:'https://'+tenant+'.'+shard+'.myworkdayjobs.com/'+site+path};
}

async function request(url, body) {
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{Accept:'application/json',...(body && {'Content-Type':'application/json'})},
    ...(body && {method:'POST',body:JSON.stringify(body)})});
  if (!response.ok) {
    const header=response.headers.get('retry-after');
    const retryAt=header && (/^\d+$/.test(header) ? Date.now()+Number(header)*1000 : Date.parse(header));
    throw Object.assign(Error('request stopped'),{status:response.status,retryAt});
  }
  return response.json();
}

// One rotating discovery page and up to three details. No closure inference from partial scans.
async function scan(source, previous, read=request, wait=sleep, clock=Date.now) {
  if (!eligible(source)) return {status:'skipped'};
  if (Date.parse(previous?.next_attempt)>clock()) return {status:'cooldown'};
  const token=source.board_token;
  const [tenant,shard,site]=token.split(':');
  const base='https://'+tenant+'.'+shard+'.myworkdayjobs.com/wday/cxs/'+tenant+'/'+site;
  const state=structuredClone(previous?.cursor||initial());
  const jobs=[];
  let requests=0,status='ok',retry=0;
  for (const [path,time] of Object.entries(state.checked)) if(clock()-time>=7*day) delete state.checked[path];
  async function get(path,body) {
    if(requests) await wait(30000);
    requests++;
    return read(base+path,body);
  }
  try {
    if(state.pending.length<20) {
      const i=state.hub;
      const data=await get('/jobs',{appliedFacets:{},limit:20,offset:state.pages[i],searchText:hubs[i]});
      enqueue(state,data,clock());
    }
    for(let n=0;n<3 && state.pending.length;n++) {
      const path=state.pending[0];
      if(!valid(path)) throw Error('invalid queued path');
      let job;
      try { job=detail(token,path,await get(path)); }
      catch(e) {
        if(e.status!==404 && e.status!==410) throw e;
      }
      if(job) jobs.push(job);
      state.checked[path]=clock();
      state.pending.shift();
    }
  } catch(e) {
    status=Number.isInteger(e.status)?'http_'+e.status:'read_error';
    if(Number.isFinite(e.retryAt)) retry=e.retryAt;
  }
  const failures=status==='ok'?0:Math.min(4,1+(previous?.failures||0));
  const delay=[20,24,48,96,168][failures]*3600000;
  return {status,requests,jobs,cursor:state,failures,
    next_attempt:new Date(Math.max(clock()+delay,retry)).toISOString()};
}
module.exports={scan,targets,eligible,initial,enqueue,detail,regional,runBoards};

async function main() {
  const db=require('@supabase/supabase-js').createClient(process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  process.exitCode=await runBoards(db);
}

async function runBoards(db,read=request,wait=sleep,clock=Date.now) {
  async function checked(query) {
    const {data,error}=await query;
    if(error) throw Error('Database operation failed');
    return data;
  }
  let used=false,exitCode=0;
  for(const [token,name] of targets) {
    try {
      const source=await checked(db.from('collector_sources')
        .select('id,employer_name,board_token,provider,enabled,validation_status,region_filter')
        .eq('provider','workday').eq('board_token',token).single());
      if(!eligible(source)) {
        console.log(name,'skipped by registry');
        continue;
      }
      const previous=await checked(db.from('workday_daily_state').select('cursor,failures,next_attempt')
        .eq('source_id',source.id).maybeSingle());
      if(used) await wait(30000);
      const result=await scan(source,previous,read,wait,clock);
      if(result.status==='cooldown') {
        console.log('::warning::'+name+' skipped. Workday cooldown until '+new Date(previous.next_attempt).toISOString());
        continue;
      }
      used=true;
      const n=await checked(db.rpc('record_daily_workday',{p_source:source.id,p_token:token,p_result:result}));
      if(n!==result.jobs.length) throw Error('Unexpected staging count');
      console.log(name,result.status,'requests',result.requests,'staged',n,'next eligible',result.next_attempt);
      if(result.status!=='ok') {
        console.log('::warning::'+name+' stopped with '+result.status);
        if(!['http_429','http_503'].includes(result.status)) exitCode=1;
      }
    } catch {
      // Never expose credentials, response bodies or database details in Actions.
      console.error('::error::'+name+' failed during registry lookup, scan or staging');
      exitCode=1;
    }
  }
  return exitCode;
}
if(require.main===module) main().catch(()=>{
  console.error('::error::Workday collector failed. Check registry, credentials and staging migrations.');
  process.exitCode=1;
});
