import {githubIdentity,githubKeys,validateRows,boundedJson} from './guard.mjs';

const reply=(status:number,body:object)=>Response.json(body,{status,headers:{
  'Cache-Control':'no-store','X-Directory-LinkedIn':'1'
}});
Deno.serve(async req=>{
  if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
  const auth=req.headers.get('Authorization')||'';
  if(!auth.startsWith('Bearer ')||!await githubIdentity(auth.slice(7),githubKeys))return reply(401,{error:'Invalid workflow identity'});
  if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return reply(415,{error:'JSON required'});
  let rows;
  try{rows=validateRows(await boundedJson(req));}catch{return reply(400,{error:'Invalid directory batch'});}
  if(!rows.length)return reply(200,{submitted:0});
  const url=Deno.env.get('SUPABASE_URL'), key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!key)return reply(503,{error:'Publisher not configured'});
  // Only this fixed table is writable through the endpoint. No delete, read, or arbitrary operation.
  try{
    const res=await fetch(new URL('/rest/v1/priority_directory?on_conflict=id',url),{
      method:'POST',headers:{'Content-Type':'application/json',apikey:key,Authorization:'Bearer '+key,Prefer:'resolution=merge-duplicates,return=minimal'},
      body:JSON.stringify(rows),redirect:'error',signal:AbortSignal.timeout(20000)
    });
    if(!res.ok){console.error('Directory upsert HTTP',res.status);return reply(502,{error:'Directory upsert failed'});}
    return reply(200,{submitted:rows.length});
  }catch{return reply(502,{error:'Directory upsert failed'});}
});
