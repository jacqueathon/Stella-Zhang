import {readFileSync} from 'node:fs';
const endpoint='https://ifjnbaphheuhunpvyqvk.supabase.co/functions/v1/priority-directory-publish';
const rows=JSON.parse(readFileSync('directory.json','utf8'));
if(!Array.isArray(rows)||rows.length>400)throw Error('Unexpected directory batch');
if(rows.length){
  for(const headers of [{'Content-Type':'application/json'},{'Content-Type':'application/json',Authorization:'Bearer invalid'}]){
    const denied=await fetch(endpoint,{method:'POST',headers,body:'[]',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(denied.status!==401)throw Error('Directory authorization negative check failed: HTTP '+denied.status);
  }
  console.log('Directory authorization: anonymous and invalid identity rejected');
  const {ACTIONS_ID_TOKEN_REQUEST_URL:url,ACTIONS_ID_TOKEN_REQUEST_TOKEN:key}=process.env;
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
    body:JSON.stringify(rows),redirect:'error',signal:AbortSignal.timeout(45000)
  });
  if(!response.ok)throw Error('Directory publish failed: HTTP '+response.status);
  const {submitted}=await response.json();
  if(submitted!==rows.length)throw Error('Unexpected directory publish count');
}
console.log('Directory records submitted:',rows.length);
