// Consume one reservation per outbound attempt, including unsuccessful searches.
// Never log queries, bearer tokens, search results or provider errors.
const origin='https://hydrastack.vercel.app';
const headers={'Access-Control-Allow-Origin':origin,
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'private, no-store'};
const reply=(data,status=200)=>Response.json(data,{headers,status});
const terms=new Map([
  ['manager','(manager OR director OR "head of")'],
  ['alumni','("UC Irvine" OR "University of California, Irvine" OR UCI)'],
  ['recruiter','(recruiter OR "talent acquisition")']
]);
function clean(s,max){
  if(typeof s!=='string'||s.length>max)return '';
  return s.replace(/[^\p{L}\p{N} .&'+,-]/gu,' ').replace(/\s+/g,' ').trim();
}
export function queryFor({company,team,kind}){
  const name=clean(company,180),unit=clean(team,80);
  if(!name || !terms.has(kind))return '';
  return ['site:linkedin.com/in/','"'+name+'"',kind==='manager'&&unit?'"'+unit+'"':'',terms.get(kind)].filter(Boolean).join(' ');
}
export function cards(results){
  const seen=new Set(),out=[];
  for(const row of results){
    try{
      const u=new URL(row.url);
      if(u.protocol!=='https:'||u.username||u.password||u.port||
         !/^(?:[a-z]{2,3}\.)?linkedin\.com$/.test(u.hostname)||
         !/^\/in\/[\w%.-]+\/?$/.test(u.pathname)||typeof row.title!=='string'||!row.title)continue;
      const id=u.pathname.toLowerCase().replace(/\/$/,'');
      if(seen.has(id))continue;
      seen.add(id);
      out.push({title:row.title,url:u.origin+u.pathname,description:typeof row.description==='string'?row.description:''});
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
  const base=env('SUPABASE_URL'),secret=env('SUPABASE_SERVICE_ROLE_KEY'),key=env('ATLAS_BRAVE_SEARCH_KEY');
  let quota;
  try{
    const call=(url,options)=>request(url,{...options,redirect:'error',signal:AbortSignal.timeout(9000)});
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
    const result=await call(base+'/rest/v1/rpc/atlas_people_quota',{method:'POST',
      headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'},
      body:JSON.stringify({member_id:member.id,reserve})});
    if(!result.ok)throw Error();
    quota=await result.json();
    if(!reserve||quota.status!=='reserved')return reply(quota);
    const params=new URLSearchParams({q,count:'10',country:'US',search_lang:'en',text_decorations:'false',spellcheck:'false'});
    const response=await call('https://api.search.brave.com/res/v1/web/search?'+params,{
      headers:{Accept:'application/json','X-Subscription-Token':key}});
    if(!response.ok)throw Error();
    return reply({...quota,status:'done',results:cards((await response.json()).web?.results||[])});
  }catch{return reply({...quota,status:'unavailable'});}
}
