import {readFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync('directory.json','utf8'));
if(!Array.isArray(rows)||rows.length>150)throw Error('Unexpected directory batch');
if(rows.length){
  const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=process.env;
  if(!key||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))throw Error('Check collector secrets');
  const headers={'Content-Type':'application/json',apikey:key,Prefer:'resolution=merge-duplicates,return=minimal'};
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  const response=await fetch(new URL('/rest/v1/priority_directory?on_conflict=id',url),{
    method:'POST',headers,body:JSON.stringify(rows),redirect:'error',signal:AbortSignal.timeout(30000)
  });
  if(!response.ok)throw Error('Directory write failed: HTTP '+response.status);
}
console.log('Directory records submitted:',rows.length);
