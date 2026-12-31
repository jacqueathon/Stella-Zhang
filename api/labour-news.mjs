// Only fixed public sources. Never pass account, search, request or cookie data upstream.
const source='https://www.bls.gov/opub/ted/';
const maxBytes=512*1024;
const day=86400000;
const article=/^(?:(?:https:\/\/www\.bls\.gov)?\/opub\/ted\/|\.\/)?20\d{2}\/[a-z0-9][a-z0-9-]*\.htm$/;
const relevant=/\b(?:(?:un)?employment|employers?|employees?|work(?:ers?|force|place)?|labou?r|jobs?|hiring|hires?|layoffs?|occupations?|occupational|unemployed|employed|earnings|wages?|salaries|payrolls?|compensation|quits?|productivity)\b/i;
const months='January February March April May June July August September October November December'.split(' ');
const dateText='('+months.join('|')+') (\\d{1,2}), (20\\d{2})';
const after=new RegExp('^'+dateText+'\\b');
const before=new RegExp('\\b'+dateText+'$');
const entities={nbsp:' ',amp:'&',quot:'"',apos:"'",rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—',dollar:'$'};

function plain(html){
  return html.replace(/<[^>]*>/g,' ').replace(/&([a-z]+|#\d{1,7}|#x[\da-f]{1,6});/gi,(raw,code)=>{
    if(code[0]!=='#')return Object.hasOwn(entities,code)?entities[code]:raw;
    const n=Number(code.slice(1).replace(/^x/i,'0x'));
    return n>=32&&n<=0x10ffff?String.fromCodePoint(n):'';
  }).replace(/\s+/g,' ').trim();
}

const claims='https://www.dol.gov/index.php/newsroom/releases/eta';
const claimTitle='Unemployment Insurance Weekly Claims Report';
const archiveDate=/^\((\d{2})\/(\d{2})\/(20\d{2})\)/;
const pad=n=>String(n).padStart(2,'0');

function validDate(parts,numeric,today){
  if(!parts)return null;
  const [,month,d,year]=parts;
  const m=numeric?Number(month):months.indexOf(month)+1;
  const date=year+'-'+pad(m)+'-'+pad(Number(d));
  const time=Date.parse(date);
  return Number.isFinite(time)&&time<=today&&today-time<7*day&&
    new Date(time).toISOString().slice(0,10)===date?date:null;
}

// Associate dates only with the adjacent link. The TED featured article and
// annual index carry trailing dates. Recent TED and DOL releases use leading dates.
function latest(html,kind,today,year){
  const page=html.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const recent=page.search(/Recent\s+Articles/i);
  const links=/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  let newest=null,previous=0;
  for(const link of page.matchAll(links)){
    const start=previous;
    previous=link.index+link[0].length;
    const href=link[1].match(/\shref\s*=\s*(["'])([^"']+)\1/i)?.[2];
    if(!href||/\s(?:hidden\b|aria-hidden\s*=\s*["']?true)/i.test(link[1]))continue;
    const title=plain(link[2]);
    if(title.length<12||title.length>200||title.split(' ').length>25||/[<>\u0000-\u001f\ufffd]|&\w+;/.test(title))continue;
    let url,date;
    if(kind==='claims'){
      if(title!==claimTitle)continue;
      date=validDate(before.exec(plain(page.slice(start,link.index))),false,today);
      const id=href.match(/^(?:https:\/\/www\.dol\.gov)?(?:\/index\.php)?\/newsroom\/releases\/eta\/eta(20\d{6})$/)?.[1];
      if(!date||id!==date.replaceAll('-',''))continue;
      url='https://www.dol.gov/newsroom/releases/eta/eta'+id;
    }else{
      if(!relevant.test(title))continue;
      const annual=kind==='archive';
      const slug=annual&&/^(?:\.\/)?[a-z0-9][a-z0-9-]*\.htm$/.test(href);
      if(!slug&&!article.test(href))continue;
      const tail=plain(page.slice(previous,previous+512).split(/<a\b/i,1)[0]);
      const parts=annual?archiveDate.exec(tail):recent>=0&&link.index>recent
        ?before.exec(plain(page.slice(start,link.index))):after.exec(tail);
      date=validDate(parts,annual,today);
      if(!date||annual&&date.slice(0,4)!==String(year))continue;
      url=new URL(href,slug?source+year+'/':source).href;
      if(!url.startsWith(source+date.slice(0,4)+'/'))continue;
    }
    if(!newest||date>newest.date)newest={title,url,date};
  }
  return newest;
}

async function read(url,kind,today,year,budget){
  try{
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(budget),
      headers:{accept:'text/html','user-agent':'HydraStack-Briefing/1.0 (+https://hydrastack.vercel.app/)'}});
    if(!response.ok||!/^text\/html\b/i.test(response.headers.get('content-type')||'')){
      await response.body?.cancel();
      return {reason:response.ok?'content':String(response.status)};
    }
    let size=0,html='';
    const decoder=new TextDecoder();
    for await(const chunk of response.body){
      size+=chunk.byteLength;
      if(size>maxBytes)return {reason:'size'};
      html+=decoder.decode(chunk,{stream:true});
    }
    const item=latest(html+decoder.decode(),kind,today,year);
    return {item,reason:item?'ok':'no-match'};
  }catch(error){
    return {reason:error?.name==='TimeoutError'?'timeout':'network'};
  }
}

async function load(){
  const now=Date.now(),today=Math.floor(now/day)*day,year=new Date(today).getUTCFullYear();
  const attempts=[['ted',source,year],['archive',source+year+'/',year]];
  if(today-Date.UTC(year,0,1)<6*day)attempts.push(['archive',source+(year-1)+'/',year-1]);
  attempts.push(['claims',claims,year]);
  const trace=[];
  let blocked=false;
  for(const [kind,url,issueYear] of attempts){
    if(blocked&&kind==='archive')continue;
    const budget=Math.min(kind==='ted'?2000:1150,3850-(Date.now()-now));
    if(budget<200)break;
    const {reason,item}=await read(url,kind,today,issueYear,budget);
    trace.push(kind+'='+reason);
    if(item)return {item,trace};
    if(['401','403','429'].includes(reason))blocked=true;
  }
  return {item:null,trace};
}

// Coalesce concurrent visitors on a warm function. Cache only validated
// public records. An older backup never displaces a newer verified headline.
export function createHandler(){
  let pending,previous;
  return async function handler(req,res){
    if(req.method!=='GET'){
      res.setHeader('Allow','GET');
      return res.status(405).json({item:null});
    }
    pending??=load().finally(()=>{pending=null;});
    const {item:incoming,trace}=await pending;
    const now=Date.now();
    if(previous&&(now-Date.parse(previous.date)>=7*day||Date.parse(previous.date)>now))previous=null;
    const retained=previous&&(!incoming||previous.date>incoming.date);
    const item=retained?previous:incoming;
    previous=item;
    const remaining=item?Math.floor((Date.parse(item.date)+7*day-now)/1000):0;
    const ttl=item?Math.max(0,Math.min(retained?300:3600,remaining)):300;
    res.setHeader('Cache-Control','public, max-age=0, s-maxage='+ttl);
    res.setHeader('X-Hydra-News',trace.join(';')+';result='+(retained?'retained':item?'verified':'empty'));
    return res.status(200).json({item});
  };
}

export default createHandler();
