'use strict';
const reports = require('./merage-employers.json');
const feeds = ['Summer2027-Internships','New-Grad-Positions'];
const report = 'https://merage.uci.edu/_files/documents/career-center/Employment-Report_compiled_2025_v2.pdf';
const cities = new Map();
function register(county, names) {
  for (const city of names.split('|')) cities.set(city.toLowerCase(), {city, region:county+' County'});
}
register('Orange','Aliso Viejo|Anaheim|Brea|Buena Park|Costa Mesa|Cypress|Dana Point|Fountain Valley|Fullerton|Garden Grove|Huntington Beach|Irvine|La Habra|La Palma|Laguna Beach|Laguna Hills|Laguna Niguel|Laguna Woods|Lake Forest|Los Alamitos|Mission Viejo|Newport Beach|Orange|Placentia|Rancho Santa Margarita|San Clemente|San Juan Capistrano|Santa Ana|Seal Beach|Stanton|Tustin|Villa Park|Westminster|Yorba Linda|Foothill Ranch|Newport Coast|Rancho Mission Viejo');
register('Los Angeles','Agoura Hills|Alhambra|Arcadia|Artesia|Avalon|Azusa|Baldwin Park|Bell|Bell Gardens|Bellflower|Beverly Hills|Bradbury|Burbank|Calabasas|Carson|Cerritos|Claremont|Commerce|Compton|Covina|Cudahy|Culver City|Diamond Bar|Downey|Duarte|El Monte|El Segundo|Gardena|Glendale|Glendora|Hawaiian Gardens|Hawthorne|Hermosa Beach|Hidden Hills|Huntington Park|Industry|City of Industry|Inglewood|Irwindale|La Cañada Flintridge|La Habra Heights|La Mirada|La Puente|La Verne|Lakewood|Lancaster|Lawndale|Lomita|Long Beach|Los Angeles|Lynwood|Malibu|Manhattan Beach|Maywood|Monrovia|Montebello|Monterey Park|Norwalk|Palmdale|Palos Verdes Estates|Paramount|Pasadena|Pico Rivera|Pomona|Rancho Palos Verdes|Redondo Beach|Rolling Hills|Rolling Hills Estates|Rosemead|San Dimas|San Fernando|San Gabriel|San Marino|Santa Clarita|Santa Fe Springs|Santa Monica|Sierra Madre|Signal Hill|South El Monte|South Gate|South Pasadena|Temple City|Torrance|Vernon|Walnut|West Covina|West Hollywood|Westlake Village|Whittier|Marina del Rey|Playa Vista|Woodland Hills|Venice|Sherman Oaks|Hollywood|Van Nuys|Universal City|Chatsworth|Northridge|Valencia|Encino|Sylmar|Canoga Park|Rowland Heights|Westwood');
function place(location) {
  const parts=String(location).toLowerCase().split(',').map(x=>x.trim());
  if (!['ca','california'].includes(parts.pop())) return;
  return cities.get(parts.pop());
}
const aliases = new Map(Object.entries({
  anduril:'anduril industries', 'ernst and young':'ey',skyworks:'skyworks solutions',
  'the irvine company':'irvine company','booz allen':'booz allen hamilton',
  'rocket lab usa':'rocket lab','the boeing company':'boeing'
}));
function key(name) {
  const k=String(name).normalize('NFKC').toLowerCase().replace(/&/g,' and ')
    .replace(/[.’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    .replace(/( (incorporated|inc|corporation|corp|llc|llp|ltd|limited))+$/,'');
  return aliases.get(k)||k;
}
const grads=new Map();
for(const [label,names] of Object.entries(reports)){
  const [program,year,page]=label.split(' ');
  for(const name of names){
    const k=key(name);
    if(!grads.has(k)) grads.set(k,{uci_program:program,uci_year:+year,uci_url:report+'#page='+page});
  }
}
function board(u) {
  const [a,b]=u.pathname.split('/').filter(Boolean);
  if(!a || !/^[a-z0-9_-]+$/i.test(a)) return null;
  const hosts=new Map([['boards.greenhouse.io','greenhouse'],['job-boards.greenhouse.io','greenhouse'],
    ['jobs.ashbyhq.com','ashby'],['jobs.lever.co','lever'],['jobs.smartrecruiters.com','smartrecruiters']]);
  if(hosts.has(u.host))return hosts.get(u.host)+':'+a;
  const wd=u.host.match(/^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$/);
  const site=/^[a-z]{2}-[a-z]{2}$/i.test(a)?b:a;
  if(wd && site && /^[\w-]+$/.test(site)) return 'workday:'+wd[1]+':'+wd[2]+':'+site;
  return null;
}
function discover({prospects,sources},lists,now=Date.now()){
  const existing=new Map(prospects.map(p=>[key(p.name),p]));
  const skip=new Set(sources.map(s=>key(s.employer_name)));
  for(const p of prospects)if(p.discovery_status!=='candidate')skip.add(key(p.name));
  const known=new Set(sources.map(s=>(s.provider+':'+s.board_token).toLowerCase()));
  const leads=new Map();
  for(const [feed,rows] of Object.entries(lists)){
    for(const x of rows){
      if(x?.active!==true || x.is_visible!==true || !Array.isArray(x.locations) ||
        typeof x.company_name!=='string' || !Number.isSafeInteger(x.date_posted))continue;
      const age=now-x.date_posted*1000;
      if(age<0 || age>120*86400000)continue;
      const name=x.company_name.trim(), k=key(name);
      if(!k || name.length>160 || /[\x00-\x1f<>]/.test(name) || skip.has(k))continue;
      const location=x.locations.map(place).find(Boolean);
      if(!location)continue;
      let url;
      try {url=new URL(x.url)} catch {continue}
      if(url.protocol!=='https:' || url.username || url.password || url.port || url.href.length>1600)continue;
      const hint=board(url);
      if(hint && known.has(hint.toLowerCase()))continue;
      const school=grads.get(k);
      const priority=school?.uci_program==='MSBA'?1:school?2:3;
      const row={employer_key:k,employer_name:name,...location,priority,feed,
        posting_url:url.href,posted_on:new Date(x.date_posted*1000).toISOString().slice(0,10),
        board_hint:hint,uci_program:school?.uci_program||null,uci_year:school?.uci_year||null,
        uci_url:school?.uci_url||null,last_seen:new Date(now).toISOString().slice(0,10),
        prospect_id:existing.get(k)?.id||null};
      const old=leads.get(k);
      if(!old || row.posted_on>old.posted_on || (row.posted_on===old.posted_on && hint && !old.board_hint))leads.set(k,row);
    }
  }
  return [...leads.values()].sort((a,b)=>a.priority-b.priority || b.posted_on.localeCompare(a.posted_on) || a.employer_key.localeCompare(b.employer_key));
}
module.exports={discover,key,place,board};

async function listings(feed){
  const endpoint='https://raw.githubusercontent.com/SimplifyJobs/'+feed+'/dev/.github/scripts/listings.json';
  const response=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('Feed HTTP '+response.status);
  let size=0;
  const parts=[];
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>64000000)throw Error('Feed exceeds size limit');
    parts.push(chunk);
  }
  const rows=JSON.parse(Buffer.concat(parts).toString('utf8'));
  if(!Array.isArray(rows)||!rows.some(x=>x?.active && x.is_visible && Array.isArray(x.locations) && x.company_name && x.date_posted))
    throw Error('Unexpected feed format');
  return rows;
}
async function checked(query){
  const {data,error}=await query;
  if(error) throw Error('Discovery database operation failed');
  return data;
}
async function all(db,table,cols){
  const rows=[];
  for(;;){
    const page=await checked(db.from(table).select(cols).order('id').range(rows.length,rows.length+499));
    if(!page.length)return rows;
    rows.push(...page);
  }
}
function prospect(row){
  return {normalized_name:row.employer_key,name:row.employer_name,city:row.city,region:row.region,
    discovery_source:'SimplifyJobs/'+row.feed,evidence_url:row.posting_url,
    discovery_status:'candidate',priority:row.priority};
}
async function save(db,rows){
  for(let i=0;i<rows.length;i+=100){
    const batch=rows.slice(i,i+100),fresh=batch.filter(x=>!x.prospect_id);
    if(fresh.length){
      await checked(db.from('employer_prospects').upsert(fresh.map(prospect),
        {onConflict:'normalized_name',ignoreDuplicates:true}));
      const found=await checked(db.from('employer_prospects').select('id,normalized_name,discovery_status')
        .in('normalized_name',fresh.map(r=>r.employer_key)));
      for(const row of fresh){
        const match=found.find(x=>x.normalized_name===row.employer_key);
        if(!match || match.discovery_status!=='candidate')throw Error('Prospect changed during discovery');
        row.prospect_id=match.id;
      }
    }
    await checked(db.from('employer_discovery_leads').upsert(batch,{onConflict:'employer_key'}));
  }
}
async function main(){
  const write=process.argv.includes('--save');
  const db=require('@supabase/supabase-js').createClient(process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const [prospects,sources]=await Promise.all([
    all(db,'employer_prospects','id,name,discovery_status'),
    all(db,'collector_sources','provider,board_token,employer_name')]);
  if(!sources.length || !prospects.length)throw Error('Missing registry');
  const lists={};
  for(const feed of feeds)lists[feed]=await listings(feed);
  const rows=discover({prospects,sources},lists);
  if(!rows.length || rows.length>1500)throw Error('Unexpected lead count');
  const fresh=rows.filter(x=>!x.prospect_id).length;
  if(write)await save(db,rows);
  console.log('Mode:',write?'saved':'preview');
  console.log('Local employer leads:',rows.length);
  console.log('New prospect matches:',fresh);
  console.log('UCI report matches:',rows.filter(x=>x.uci_url).length);
  console.log('Board hints:',rows.filter(x=>x.board_hint).length);
}
module.exports.save=save;
if(require.main===module)main().catch(()=>{
  console.error('Discovery failed. Check feeds, schema and service credentials. Retry is idempotent.');
  process.exitCode=1;
});
