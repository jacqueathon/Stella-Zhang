import {leadershipSources} from './source-policy.mjs';
const ISSUER='https://token.actions.githubusercontent.com';
export const AUDIENCE='https://ifjnbaphheuhunpvyqvk.supabase.co/functions/v1/priority-directory-publish';
const REPO='jacqueathon/Stella-Zhang';
const REF='refs/heads/main';
const WORKFLOW=REPO+'/.github/workflows/priority-directory.yml@'+REF;
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(s)));
const enc=new TextEncoder();
export async function githubIdentity(token, getKeys, now=Math.floor(Date.now()/1000)){
  if(typeof token!=='string'||token.length>16384||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))return false;
  try{
    const [h,p,s]=token.split('.'), header=json(h), claims=json(p);
    if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>160)return false;
    if(claims.iss!==ISSUER||claims.aud!==AUDIENCE||
      claims.repository!==REPO||claims.repository_id!=='1453486926'||claims.repository_owner_id!=='355166466'||
      claims.ref!==REF||claims.workflow_ref!==WORKFLOW||claims.runner_environment!=='github-hosted'||
      !['schedule','workflow_dispatch'].includes(claims.event_name)||
      ![claims.iat,claims.nbf,claims.exp].every(Number.isSafeInteger)||
      claims.iat>now+30||claims.nbf>now+30||claims.exp<=now||claims.exp-claims.iat>900||claims.iat<now-900)return false;
    const keys=await getKeys(), matches=keys.filter(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
    if(matches.length!==1)return false;
    const key=await crypto.subtle.importKey('jwk',matches[0],{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),enc.encode(h+'.'+p));
  }catch{return false;}
}
export async function githubKeys(){
  const r=await fetch(ISSUER+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error('Identity keys unavailable');
  const j=await r.json();
  if(!Array.isArray(j.keys)||j.keys.length>64)throw Error('Invalid identity keys');
  return j.keys;
}
const fields={id:[28,28],name:[3,100],title:[2,150],company:[2,140],school:[0,140],topic:[2,180],kind:[7,10],source_url:[12,1024],checked_on:[10,10]};
export function validateRows(rows, today=new Date().toISOString().slice(0,10)){
  if(!Array.isArray(rows)||rows.length>400)throw Error('Unexpected batch');
  const ids=new Set(), profiles=new Set();
  let hasProfiles=false;
  const validated=rows.map(row=>{
    if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Unexpected fields');
    const hasLink=Object.hasOwn(row,'linkedin_url');
    if(Object.keys(row).length!==Object.keys(fields).length+Number(hasLink))throw Error('Unexpected fields');
    const out={};
    for(const [k,[min,max]] of Object.entries(fields)){
      const v=row[k];
      if(!Object.hasOwn(row,k)||typeof v!=='string'||v.length<min||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw Error('Invalid field');
      out[k]=v;
    }
    if(hasLink){
      hasProfiles=true;
      const link=row.linkedin_url;
      if(link!==null){
        if(typeof link!=='string'||!/^https:\/\/www\.linkedin\.com\/in\/[A-Za-z0-9_-]{1,100}$/.test(link))throw Error('Invalid profile');
        if(profiles.has(link.toLowerCase()))throw Error('Ambiguous profile');
        profiles.add(link.toLowerCase());
      }
      out.linkedin_url=link;
    }
    if(!/^net-[a-f0-9]{24}$/.test(out.id)||ids.has(out.id)||out.checked_on!==today||!['speaker','leadership'].includes(out.kind))throw Error('Invalid record');
    ids.add(out.id);
    if(/@|https?:|\d[\d ().+-]{7,}\d/i.test([out.name,out.title,out.company,out.school,out.topic].join(' ')))throw Error('Unexpected contact details');
    const u=new URL(out.source_url);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)throw Error('Invalid source');
    const leadership=out.kind==='leadership'&&Object.hasOwn(leadershipSources,out.source_url)&&leadershipSources[out.source_url]===out.company;
    const speaker=out.kind==='speaker'&&((u.hostname==='ics.uci.edu'&&/^\/event\/[^/]+\/?$/.test(u.pathname))||(u.hostname==='merage.uci.edu'&&/^\/events\/20\d{2}\/\d{2}\/[^/]+\.html$/.test(u.pathname)));
    if(!leadership&&!speaker)throw Error('Source not allowed');
    return out;
  });
  // PostgREST bulk writes require identical keys. Keep old clients compatible
  // and clear stale links when an updated directory no longer confirms them.
  if(hasProfiles)for(const row of validated)row.linkedin_url??=null;
  return validated;
}
export async function boundedJson(req){
  if(!req.body)throw Error('Missing body');
  const reader=req.body.getReader(), chunks=[];let size=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;if(size>262144){await reader.cancel();throw Error('Body too large');}chunks.push(value);}
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
