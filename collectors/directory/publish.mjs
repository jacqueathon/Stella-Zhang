import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const endpoint='https://ifjnbaphheuhunpvyqvk.supabase.co/functions/v1/priority-directory-publish';
const byteLimit=262144;

export async function publishDirectory(rows,{fetch=globalThis.fetch,env=process.env,log=console}={}){
  if(!Array.isArray(rows)||rows.length>400)throw Error('Unexpected directory batch');
  if(!rows.length)return;
  // Reuse the required identity checks to detect the old strict field list.
  // During a staged rollout the old endpoint can still refresh every person.
  let supportsProfiles=true;
  for(const headers of [{'Content-Type':'application/json'},{'Content-Type':'application/json',Authorization:'Bearer invalid'}]){
    const denied=await fetch(endpoint,{method:'POST',headers,body:'[]',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(denied.status!==401)throw Error('Directory authorization negative check failed: HTTP '+denied.status);
    supportsProfiles &&= denied.headers.get('X-Directory-LinkedIn')==='1';
  }
  log.log('Directory authorization: anonymous and invalid identity rejected');
  let batch=rows.map(row=>({...row,linkedin_url:row.linkedin_url??null}));
  if(!supportsProfiles||Buffer.byteLength(JSON.stringify(batch))>byteLimit){
    log.warn('::warning::Publishing directory facts only. '+(!supportsProfiles?'Publisher does not advertise LinkedIn support.':'Profile fields exceed the batch size limit.'));
    batch=rows.map(({linkedin_url,...facts})=>facts);
  }
  const body=JSON.stringify(batch);
  if(Buffer.byteLength(body)>byteLimit)throw Error('Directory batch exceeds size limit');
  const {ACTIONS_ID_TOKEN_REQUEST_URL:url,ACTIONS_ID_TOKEN_REQUEST_TOKEN:key}=env;
  if(!url||!key)throw Error('Missing GitHub OIDC identity permission');
  const tokenUrl=new URL(url);
  if(tokenUrl.protocol!=='https:')throw Error('Invalid identity endpoint');
  tokenUrl.searchParams.set('audience',endpoint);
  const identity=await fetch(tokenUrl,{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!identity.ok)throw Error('GitHub identity request failed: HTTP '+identity.status);
  const {value}=await identity.json();
  if(typeof value!=='string'||!value)throw Error('Missing GitHub identity');
  const response=await fetch(endpoint,{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+value},
    body,redirect:'error',signal:AbortSignal.timeout(45000)
  });
  if(!response.ok)throw Error('Directory publish failed: HTTP '+response.status);
  const {submitted}=await response.json();
  if(submitted!==rows.length)throw Error('Unexpected directory publish count');
  log.log('LinkedIn profiles submitted:',batch.filter(row=>row.linkedin_url).length);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=JSON.parse(readFileSync('directory.json','utf8'));
  await publishDirectory(rows);
  console.log('Directory records submitted:',rows.length);
}
