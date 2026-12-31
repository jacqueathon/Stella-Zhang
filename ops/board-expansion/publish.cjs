'use strict';
const fs=require('node:fs');
const {batches}=require('./prepare.cjs');
function publisher(env=process.env,request=global.fetch) {
  const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=env;
  if(!key||!/^https:\/\/ifjnbaphheuhunpvyqvk\.supabase\.co\/?$/.test(url))throw Error('Configuration');
  const headers={apikey:key,'Content-Type':'application/json'};
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  const target=new URL('/rest/v1/rpc/publish_regional_jobs',url);
  return async items=>{
    const response=await request(target,{method:'POST',headers,redirect:'error',
      body:JSON.stringify({items}),signal:AbortSignal.timeout(45000)});
    if(!response.ok || await response.json()!==items.length)throw Error('Write not confirmed');
  };
}
async function publish(groups,send) {
  if(!Array.isArray(groups)||!groups.length)throw Error('Missing collection');
  let saved=0, failures=0, complete=0;
  for(const {token,rows} of groups){
    try {
      if(!Array.isArray(rows)||!rows.every(row=>row.token===token))throw Error('Mixed board');
      for(const batch of batches(rows)) {
        await send(batch);
        saved+=batch.length;
      }
      complete++;
    } catch {
      failures++;
      // Do not retry ambiguous saves or continue during a service outage.
      if(failures>=5 && complete===0)break;
    }
  }
  return {saved,complete,failures};
}
module.exports={publish,publisher};
if(require.main===module){
  const start=async()=>{
    const groups=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
    const {saved,complete,failures}=await publish(groups,publisher());
    const summary='Regional boards completed '+complete+' | jobs saved '+saved+' | write failures '+failures;
    console.log(summary);
    if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
    if(failures || !saved)process.exitCode=1;
  };
  start().catch(()=>{console.error('::error::Regional publish unavailable');process.exitCode=1;});
}
