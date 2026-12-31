import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import descriptions from '../hydrastack/descriptions.cjs';
import reads from '../hydrastack/board-reads.cjs';

const boards = {
  lever:'https://api.lever.co/v0/postings/',
  ashby:'https://api.ashbyhq.com/posting-api/job-board/',
  greenhouse:'https://boards-api.greenhouse.io/v1/boards/',
  smartrecruiters:'https://api.smartrecruiters.com/v1/companies/'
};
const hosts = {lever:['jobs.lever.co'],ashby:['jobs.ashbyhq.com'],
  greenhouse:['boards.greenhouse.io','job-boards.greenhouse.io'],smartrecruiters:['jobs.smartrecruiters.com']};

// Only accept a spelled-out US state when the entire remaining geography matches.
const states=new Set(('alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia').split('|'));
export function scope(place, mode='', country='', title=''){
  const label=place+' '+title;
  if (/hybrid|on[ -]?site|in[ -]?office|not remote|no remote|remote (?:option|possible)|remote[- ]eligible|non[- ]remote|remote friendly/i.test(label)
    || /hybrid|onsite|on-site/i.test(mode) || (country && !/^(us|usa|united states( of america)?)$/i.test(country))) return '';
  if(!(/^remote$/i.test(mode)||/\bremote\b/i.test(label))) return '';
  const state=place.toLowerCase().replace(/\bremote\b/g,'').replace(/^[\s,()–-]+|[\s,()–-]+$/g,'');
  const us=!!country||states.has(state)||/\b(?:united states(?: of america)?|u\.?s\.?a?)\b/i.test(place);
  const ca=/\bcalifornia\b/i.test(place)||(/\bCA\b/.test(place)&&(!/\bcanada\b/i.test(place))&&(us||/,\s*CA\b/.test(place)));
  if(/\b(?:except|excluding|outside|non[- ]?us|not in|canada|emea|europe|india|uk)\b/i.test(place))return '';
  return ca?'ca':us?'us':'';
}
function check(ok){if(!ok) throw Error('Unexpected source response')}
async function json(url,options={}){
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000),...options});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
}
export async function collect({provider:p,board_token:token,max_jobs:cap},read=json){
  check(Object.hasOwn(boards,p)&&/^[\w-]+(?:\.[\w-]+)*$/.test(token)&&Number.isInteger(cap));
  const base=boards[p]+token, smart=p==='smartrecruiters';
  let rows=[];
  if(smart){
    let total;
    do{
      const a=await read(base+'/postings?country=us&limit=100&offset='+rows.length);
      total??=a.totalFound;
      check(Number.isInteger(total)&&total===a.totalFound&&total<=cap&&Array.isArray(a.content)&&(a.content.length||!total));
      rows.push(...a.content);
    }while(rows.length<total);
    check(rows.length===total);
  }else if(p==='lever'){
    for(;;){
      const a=await read(base+'?mode=json&limit=100&skip='+rows.length);
      check(Array.isArray(a)&&a.length<=100&&rows.length+a.length<=cap);
      rows.push(...a);
      if(a.length<100)break;
    }
  }else{
    const a=await read(base+(p==='greenhouse'?'/jobs?content=true':'?includeCompensation=true'));
    rows=a.jobs;
    check(a.success!==false&&(!a.meta||a.meta.total==null||a.meta.total===rows?.length));
  }
  check(Array.isArray(rows)&&rows.length<=cap&&new Set(rows.map(x=>x.id)).size===rows.length);
  const items=[];
  for(const x of rows){
    check(x.id);
    if(x.isListed===false||x.isRemote===false||x.active===false)continue;
    const loc=x.location;
    let location=smart?[loc?.city,loc?.region,loc?.country,loc?.remote?'Remote':''].filter(Boolean).join(', '):
      x.categories?.location||loc?.name||loc||'';
    const title=x.text||x.title||x.name;
    const country=smart?loc?.country:x.country||x.address?.postalAddress?.addressCountry;
    const mode=x.workplaceType||(x.isRemote?'remote':'');
    check(typeof location==='string'&&typeof title==='string');
    // A general expression of interest is not a vacancy.
    if(/^(apply here|general application|join our talent community)$| - future opportunities$/i.test(title.trim()))continue;
    const region=scope(location,mode,country,title);
    if(!region)continue;
    let url=x.hostedUrl||x.jobUrl||x.absolute_url,description;
    if(smart){
      check(/^\d+$/.test(x.id));
      await wait(300);
      const d=await read(base+'/postings/'+x.id);
      check(d.company?.identifier===token&&String(d.id)===String(x.id));
      if(d.visibility!=='PUBLIC'||d.active===false||!d.location?.remote||!/^us$/i.test(d.location.country))continue;
      url=d.postingUrl;
      description=Object.values(d.jobAd?.sections||{}).map(s=>descriptions.plain(s.text)).join('\n\n');
    }else if(p==='greenhouse'){
      description=descriptions.plain((x.content||'').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'));
    }else description=descriptions[p](x);
    const link=new URL(url);
    if(!hosts[p].includes(link.hostname)){
      console.warn('::warning::Unreviewed posting host omitted');
      continue;
    }
    // Upgrade only exact legacy Greenhouse board + job identities.
    if(p==='greenhouse'&&link.protocol==='http:'&&link.hostname==='boards.greenhouse.io'&&
      !link.port&&!link.username&&!link.password&&/^\d+$/.test(x.id)&&
      link.pathname==='/'+token+'/jobs/'+x.id)link.protocol='https:';
    check(link.protocol==='https:'&&!link.username&&!link.password&&!link.port&&description.trim());
    if(!/\bremote\b/i.test(location))location+=' · Remote';
    if(country&&!/\b(?:US|USA|United States)\b/i.test(location))location+=' · US';
    items.push({external:String(x.id),url:link.href,location,title,description,scope:region});
  }
  return {listed_count:rows.length,items};
}
async function run(){
  const save=process.argv.includes('--save'),key=process.env.SUPABASE_SECRET_KEY;
  const api=new URL('/rest/v1/',process.env.SUPABASE_URL);
  check(api.protocol==='https:'&&key);
  const headers={apikey:key,'Content-Type':'application/json'};
  if(key.startsWith('ey'))headers.Authorization='Bearer '+key;
  const sources=await json(new URL('collector_sources?select=id,provider,board_token,max_jobs&enabled=eq.true&validation_status=eq.verified&provider=in.(lever,greenhouse,ashby,smartrecruiters)&order=id',api),{headers});
  check(sources.length>0&&sources.length<1000);
  let selected=0;
  const scan=reads.createBoardRun();
  for(const board of sources){
    let stage='board';
    try{
      const observed_at=new Date().toISOString();
      const batch=await collect(board,scan.reader());
      stage='save';
      if(save)await json(new URL('rpc/hs_remote_save',api),{headers,method:'POST',body:JSON.stringify({board:board.id,observed_at,...batch})});
      selected+=batch.items.length;
    }catch(e){
      scan.failed(board,stage,e);
    }
    await wait(500);
  }
  const failed=scan.report('US remote',sources.length);
  console.log({save,boards:sources.length,selected,failed});
  if(save){
    const alerts=await json(new URL('rpc/hs_remote_alerts',api),{headers,method:'POST',body:'{}'});
    for(const alert of alerts)console.warn('::warning::'+alert);
  }
  if(failed)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(()=>{console.error('Remote run unavailable');process.exitCode=1});
