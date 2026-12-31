// One public source. Never pass account, search, request or cookie data upstream.
const source='https://www.bls.gov/opub/ted/';
const maxBytes=512*1024;
const day=86400000;
const article=/^(?:(?:https:\/\/www\.bls\.gov)?\/opub\/ted\/|\.\/)?20\d{2}\/[a-z0-9][a-z0-9-]*\.htm$/;
const relevant=/\b(?:(?:un)?employment|employers?|employees?|work(?:ers?|force|place)?|labou?r|jobs?|hiring|hires?|layoffs?|occupations?|occupational|unemployed|employed|earnings|wages?|salaries|payrolls?|compensation|quits?|productivity)\b/i;
const dateText='(January|February|March|April|May|June|July|August|September|October|November|December) (\\d{1,2}), (20\\d{2})';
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

function latest(html){
  const today=Math.floor(Date.now()/day)*day;
  const page=html.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const recent=page.search(/Recent\s+Articles/i);
  const links=/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  let newest=null,previous=0;
  for(const link of page.matchAll(links)){
    const start=previous;
    previous=link.index+link[0].length;
    const href=link[1].match(/\shref\s*=\s*(["'])([^"']+)\1/i)?.[2];
    if(!href||!article.test(href)||/\s(?:hidden\b|aria-hidden\s*=\s*["']?true)/i.test(link[1]))continue;
    const title=plain(link[2]);
    if(!relevant.test(title)||title.length>200||title.split(' ').length>25||/[<>\u0000-\u001f\ufffd]|&\w+;/.test(title))continue;
    // The featured article has its date immediately after the link. In
    // Recent Articles the date immediately precedes the headline instead.
    const published=recent>=0&&link.index>recent
      ?before.exec(plain(page.slice(start,link.index)))
      :after.exec(plain(page.slice(previous,previous+512).split(/<a\b/i,1)[0]));
    if(!published)continue;
    const [,month,d,y]=published;
    const time=Date.parse(month+' '+d+', '+y+' UTC');
    if(!Number.isFinite(time)||new Date(time).getUTCDate()!==Number(d)||time>today||today-time>=7*day)continue;
    const url=new URL(href,source);
    if(!url.pathname.startsWith('/opub/ted/'+y+'/'))continue;
    const date=new Date(time).toISOString().slice(0,10);
    if(!newest||date>newest.date)newest={title,url:url.href,date};
  }
  return newest;
}

async function read(){
  const response=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(2200)});
  if(!response.ok||!/^text\/html\b/i.test(response.headers.get('content-type')||''))return null;
  let size=0,html='';
  const decoder=new TextDecoder();
  for await(const chunk of response.body){
    size+=chunk.byteLength;
    if(size>maxBytes)return null;
    html+=decoder.decode(chunk,{stream:true});
  }
  return latest(html+decoder.decode());
}

export default async function handler(req,res){
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');
    return res.status(405).json({item:null});
  }
  const item=await read().catch(()=>null);
  res.setHeader('Cache-Control','public, max-age=0, s-maxage='+(item?21600:300));
  return res.status(200).json({item});
}
