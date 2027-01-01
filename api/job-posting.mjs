import {postingIdentity} from '../dist/job-resolve.mjs';
import {postingText} from '../dist/match-description.mjs';

// Live matches and remote openings can precede the guest catalogue. Only
// validated board tokens and IDs go to a fixed public API, never the input URL.
function source(url){
  if(!url||url.length>2048||!URL.canParse(url))return;
  const u=new URL(url);
  if(u.protocol!=='https:'||u.href!==url||u.username||u.password||u.port||url.includes('#'))return;
  if(url.includes('?')&&!/^\?gh_jid=\d+$/.test(u.search))return;
  const path=u.pathname.replace(/\/$/,'');
  const [,board,job]=path.split('/');
  if(!board||board.length>100||!/^[\w-]+(?:\.[\w-]+)*$/.test(board))return;
  if(u.host==='jobs.smartrecruiters.com'){
    const id=path.match(/^\/[^/]+\/(\d{1,24})(?:-[^/]+)?$/)?.[1];
    if(id)return {provider:'smart',board,id,api:'https://api.smartrecruiters.com/v1/companies/'+board+'/postings/'+id};
  }
  if(job&&/^[\w-]{1,80}$/.test(job)&&path==='/'+board+'/'+job){
    if(u.host==='jobs.lever.co')return {provider:'lever',board,id:job,api:'https://api.lever.co/v0/postings/'+board+'/'+job+'?mode=json'};
    if(u.host==='jobs.ashbyhq.com')return {provider:'ashby',board,id:job,api:'https://api.ashbyhq.com/posting-api/job-board/'+board};
  }
  let token,id;
  if(['boards.greenhouse.io','job-boards.greenhouse.io'].includes(u.host)){
    token=board;
    id=path.match(/^\/[^/]+\/jobs\/(\d{1,24})$/)?.[1];
  }else if(['sofi.com','www.sofi.com'].includes(u.host)){
    token='sofi';
    id=path.match(/^\/careers\/job\/(\d{1,24})$/)?.[1];
  }else if(u.host==='careers.airbnb.com'){
    token='airbnb';
    id=path.match(/^\/positions\/(\d{1,24})$/)?.[1];
  }
  if(!id||u.search&&u.searchParams.get('gh_jid')!==id)return;
  return {provider:'greenhouse',board:token,id,api:'https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs/'+id};
}

async function read(api){
  const response=await fetch(api,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(5000),
    headers:{accept:'application/json'}});
  if(!response.ok||!/^application\/json\b/i.test(response.headers.get('content-type')||'')){
    await response.body?.cancel();
    if(response.status===404||response.status===410)return null;
    throw Error('Public board unavailable');
  }
  // Ashby serves the entire public board. Bound decompressed bytes as well.
  let size=0,body='';
  const decoder=new TextDecoder();
  for await(const chunk of response.body){
    size+=chunk.byteLength;
    if(size>4*1024*1024)throw Error('Board response too large');
    body+=decoder.decode(chunk,{stream:true});
  }
  return JSON.parse(body+decoder.decode());
}

const plain=(value,limit=500)=>typeof value==='string'?postingText(value.slice(0,limit)).description:'';
// A board may add a tracking query after a link was shared. Never forward it
// to the visitor. Greenhouse has two official hosts for the same board ID.
function matches(link,url,id){
  if(link===url)return true;
  const identity=postingIdentity(url);
  if(identity.startsWith('greenhouse:'))return postingIdentity(link)===identity;
  if(typeof link!=='string'||!link.startsWith(url+'?')||url.includes('?'))return false;
  const ids=new URL(link).searchParams.getAll('gh_jid');
  return !ids.length||ids.length===1&&ids[0]===id;
}

function resolvePosting(url,{provider,id,board},data){
  const row=provider==='ashby'?data?.jobs?.find(item=>item?.id===id):data;
  if(!row||(typeof row.id!=='string'&&!Number.isSafeInteger(row.id))||String(row.id)!==id||
      row.active===false||row.isListed===false||
      (row.application_deadline&&!(Date.parse(row.application_deadline)>Date.now())))return null;
  let employer=board,title=row.title,location=row.location,description;
  if(provider==='smart'){
    if(!matches(row.postingUrl,url,id)||row.company?.identifier!==board||row.visibility!=='PUBLIC')return null;
    employer=row.company.name||board;
    title=row.name;
    location=[location?.city,location?.region,location?.country,location?.remote?'Remote':''].filter(Boolean).join(', ');
    description=Object.values(row.jobAd?.sections||{}).map(s=>s?.text).join('\n');
  }else if(provider==='lever'){
    if(!matches(row.hostedUrl,url,id))return null;
    title=row.text;
    location=row.categories?.location;
    description=[row.descriptionPlain||row.description,...(row.lists||[]).flatMap(s=>[s.text,s.content]),
      row.salaryDescriptionPlain||row.salaryDescription,row.additionalPlain||row.additional].join('\n');
  }else if(provider==='ashby'){
    if(!matches(row.jobUrl,url,id)||row.isListed!==true)return null;
    description=row.descriptionPlain||row.descriptionHtml;
  }else{
    if(!matches(row.absolute_url,url,id))return null;
    employer=row.company_name||board;
    location=row.location?.name;
    description=row.content;
  }
  title=plain(title);
  return title?{url,title,employer:plain(employer)||board,location:plain(location),description:plain(description,100000)}:null;
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');
    return res.status(405).json(null);
  }
  const params=new URL(req.url,'https://hydrastack.vercel.app').searchParams;
  const url=params.get('url'),target=params.size===1&&source(url);
  if(!target)return res.status(400).json(null);
  try{
    const job=resolvePosting(url,target,await read(target.api));
    return res.status(job?200:404).json(job);
  }catch{
    return res.status(502).json(null);
  }
}
