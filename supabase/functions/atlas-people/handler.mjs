// Spend a shared reservation before calling Brave. Only charge personal credit for usable results.
// Never log queries, bearer tokens, search results or provider errors.
const origin='https://hydrastack.vercel.app';
const headers={'Access-Control-Allow-Origin':origin,
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'private, no-store'};
const reply=(data,status=200)=>Response.json(data,{headers,status});
const terms=new Map([
  ['manager','(manager OR director OR "head of")'],
  ['recruiter','(recruiter OR "talent acquisition")']
]);
function clean(s,max){
  if(typeof s!=='string'||s.length>max)return '';
  return s.replace(/[^\p{L}\p{N} .&'+,-]/gu,' ').replace(/\s+/g,' ').trim();
}
const aliases=[
  ['University of California, Irvine','UC Irvine','UCI'],
  ['University of California, Los Angeles','UC Los Angeles','UCLA'],
  ['University of Southern California','USC'],
  ['Irvine Valley College','IVC']
];
const key=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function queryFor({company,team,kind,university}){
  const name=clean(company,180),unit=clean(team,80);
  if(!name)return '';
  if(kind==='alumni'){
    const school=clean(university,120);
    if(!/\p{L}/u.test(school))return '';
    const names=aliases.find(row=>row.some(n=>key(n)===key(school))) || [school];
    const clause=names.map(n=>'"'+n+'"').join(' OR ');
    return 'site:linkedin.com/in/ "'+name+'" '+(names.length>1?'('+clause+')':clause);
  }
  if(!terms.has(kind))return '';
  return ['site:linkedin.com/in/','"'+name+'"',kind==='manager'&&unit?'"'+unit+'"':'',terms.get(kind)].filter(Boolean).join(' ');
}
export function cards(results){
  const seen=new Set(),out=[];
  for(const row of results){
    try{
      const u=new URL(row.url);
      if(u.protocol!=='https:'||u.username||u.password||u.port||
         !/^(?:www\.|[a-z]{2}\.)?linkedin\.com$/.test(u.hostname)||
         !/^\/in\/[\w%.-]+\/?$/.test(u.pathname)||typeof row.title!=='string'||!row.title)continue;
      const id=u.pathname.toLowerCase().replace(/\/$/,'');
      if(seen.has(id))continue;
      seen.add(id);
      out.push({title:row.title,url:'https://www.linkedin.com'+u.pathname,description:typeof row.description==='string'?row.description:''});
      if(out.length===5)break;
    }catch{}
  }
  return out;
}
export async function handler(req,env,request=fetch){
  if(req.headers.has('origin') && req.headers.get('origin')!==origin)return reply({},403);
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST')return reply({},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer \S+$/i.test(auth))return reply({},401);
  const base=env('SUPABASE_URL'),secret=env('SUPABASE_SERVICE_ROLE_KEY'),key=env('ATLAS_BRAVE_SEARCH_KEY')?.trim().replace(/^(["'])(.*)\1$/,'$2');
  let quota,settle,stage="auth",http=0;
  try{
    const call=(url,options)=>request(url,{...options,redirect:'error',signal:AbortSignal.timeout(7000)});
    const user=await call(base+'/auth/v1/user',{headers:{apikey:secret,Authorization:auth}});
    if(!user.ok)return reply({},401);
    const member=await user.json();
    if(!member.id || member.is_anonymous || member.role!=='authenticated')return reply({},403);
    if(!key||env('ATLAS_BRAVE_FREE_ONLY')!=='confirmed')return reply({status:'disabled'});
    if(Number(req.headers.get('content-length'))>4096)return reply({},400);
    const body=await req.json();
    const reserve=body.action==='search';
    const q=reserve?queryFor(body):'';
    if((!reserve&&body.action!=='quota')||(reserve&&!q))return reply({},400);
    const request_id=crypto.randomUUID();
    async function account(operation){
      const result=await call(base+'/rest/v1/rpc/atlas_people_attempt',{method:'POST',
        headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'},
        body:JSON.stringify({member_id:member.id,operation,request_id})});
      if(!result.ok)throw Error();
      return result.json();
    }
    stage='quota';
    quota=await account(reserve?'start':'quota');
    if(!reserve||quota.status!=='reserved')return reply(quota);
    settle=account;
    stage='brave';
    const params=new URLSearchParams({q,count:'10',country:'US',text_decorations:'false'});
    const response=await call('https://api.search.brave.com/res/v1/web/search?'+params,{
      headers:{Accept:'application/json','X-Subscription-Token':key}});
    http=response.status;
    if(!response.ok){
      const problem=await response.json().catch(()=>null);
      const code=problem?.error?.code || problem?.code;
      const known=['SUBSCRIPTION_TOKEN_INVALID','SUBSCRIPTION_TOKEN_MISSING','VALIDATION','VALIDATION_ERROR','RATE_LIMITED','QUOTA_LIMITED','SUBSCRIPTION_NOT_FOUND','FORBIDDEN'];
      const fields=['q','count','country','text_decorations','x-subscription-token'].filter(
        field=>problem?.error?.meta?.errors?.some?.(item=>item.loc?.includes?.(field)));
      console.warn('atlas-search rejected',http,known.includes(code)?code:'other',fields.join(','));
      throw Error();
    }
    stage='parse';
    const payload=await response.json();
    if(payload?.type==='ErrorResponse'||payload?.error)throw Error();
    const results=cards(payload.web?.results||[]);
    stage='settle';
    quota=await account(results.length?'success':'release');
    settle=null;
    if(quota.status!==(results.length?'charged':'released'))throw Error();
    return reply({...quota,status:'done',results});
  }catch(error){
    // Never include raw errors, request bodies, IDs, headers or provider payloads.
    console.warn('atlas-search',stage,http,error?.name==='TimeoutError'?'timeout':'failed');
    if(settle){
      try{quota=await settle('release');}catch{console.warn('atlas-search lease will expire');}
    }
    return reply({...quota,status:'unavailable'});
  }
}
