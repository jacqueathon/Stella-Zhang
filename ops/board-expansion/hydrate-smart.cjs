'use strict';
const {setTimeout: sleep}=require('node:timers/promises');

function check(ok){if(!ok)throw Error('Invalid SmartRecruiters detail');}
function endpoint([employer,provider,token],job){
  check(provider==='smartrecruiters' && job.provider===provider && job.employer===employer &&
    typeof token==='string' && /^[A-Za-z0-9_-]{1,100}$/.test(token) &&
    typeof job.id==='string' && /^\d{1,24}$/.test(job.id) &&
    job.url==='https://jobs.smartrecruiters.com/'+token+'/'+job.id);
  return 'https://api.smartrecruiters.com/v1/companies/'+token+'/postings/'+job.id;
}

function hydrate(board,job,detail,{plain,region,now=Date.now()}){
  endpoint(board,job);
  const [employer,provider,token]=board;
  check(String(detail.id)===job.id && detail.company?.identifier===token &&
    detail.company?.name?.trim()===employer && detail.name?.trim()===job.title);
  check(detail.visibility==='PUBLIC' && detail.active===true);
  const issued=Date.parse(detail.releasedDate);
  check(Number.isFinite(issued) && issued<=now && now-issued<=180*86400000);
  const loc=detail.location;
  check(loc?.country?.toLowerCase()==='us' && /^(CA|California)$/i.test(loc.region) &&
    typeof loc.city==='string' && loc.city.trim()+', CA'===job.location &&
    job.county && region(job.location)===job.county);
  // The API may add a human-readable slug. Persist the same stable URL as
  // the preview and reject mismatches, other hosts, queries and redirects.
  check(typeof detail.postingUrl==='string' &&
    (detail.postingUrl===job.url || (detail.postingUrl.startsWith(job.url+'-') &&
      /^-[^/?#\\\s]+$/.test(detail.postingUrl.slice(job.url.length)))));
  const sections=detail.jobAd?.sections;
  check(typeof sections?.jobDescription?.text==='string' && plain(sections.jobDescription.text).trim().length>30);
  const text=[];
  for(const section of Object.values(sections)){
    for(const value of [section?.title,section?.text]){
      if(typeof value==='string' && value.trim())text.push(plain(value));
    }
  }
  const pay=detail.compensation;
  if(pay && [pay.min,pay.max].every(Number.isFinite) && pay.min>=0 && pay.max>=pay.min &&
    /^[A-Z]{3}$/.test(pay.currency) && /^[A-Z]{1,20}$/.test(pay.period)){
    text.push([pay.currency,pay.min,'-',pay.max,pay.period].join(' '));
  }
  const description=text.filter(Boolean).join('\n\n');
  check(description.length<=250000 && !description.includes('\0'));
  return {provider,external_id:job.id,title:job.title,location:job.location,source_url:job.url,
    description,employment_type:detail.typeOfEmployment?.label || null};
}

function retryMs(hint,now){
  if(hint===null)return 0;
  if(/^\d+$/.test(hint))return Number(hint)*1000;
  const instant=Date.parse(hint);
  return Number.isFinite(instant)?Math.max(0,instant-now):Infinity;
}

// One queue per run for this origin. Even callers using Promise.all get
// serial requests, at least a second apart. Never retry an individual GET.
function createSmartReader({request=global.fetch,pause=sleep,clock=Date.now}={}){
  let tail=Promise.resolve(), next=0, stopped;
  async function one(board,job){
    const url=endpoint(board,job);
    if(stopped)throw stopped;
    const delay=next-clock();
    if(delay>0)await pause(delay);
    next=clock()+1000;
    const res=await request(url,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
    const retryAfter=retryMs(res.headers.get('retry-after'),clock());
    next=Math.max(next,clock()+retryAfter);
    if([401,403,429].includes(res.status) || retryAfter>30000){
      stopped=Object.assign(Error('SmartRecruiters reads paused for this run'),{stop:true,status:res.status,retryAfter});
    }
    if(!res.ok || stopped){
      await res.body?.cancel().catch(()=>{});
      throw stopped || Object.assign(Error('SmartRecruiters HTTP '+res.status),{status:res.status,retryAfter});
    }
    check(Number(res.headers.get('content-length')||0)<=2000000);
    const body=await res.text();
    check(Buffer.byteLength(body)<=2000000);
    return JSON.parse(body);
  }
  return (board,job)=>{
    const run=tail.then(()=>one(board,job));
    tail=run.catch(()=>{});
    return run;
  };
}
const sharedReader=createSmartReader();
async function fetchDetails(board,job,options){
  const read=options.read || sharedReader;
  return hydrate(board,job,await read(board,job),options);
}
module.exports={endpoint,hydrate,createSmartReader,fetchDetails};
