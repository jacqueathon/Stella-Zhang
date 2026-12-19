'use strict';
const {key,place}=require('./daily-discovery.cjs');
const fairs=require('./uci-fairs.json');
const merage=require('./merage-employers.json');
const cheerio=require('./v52/node_modules/cheerio');
const robots=require('./v52/node_modules/robots-parser');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const day=new Date().toISOString().slice(0,10);
const agent='HydraStackDiscovery';
const hb='https://www3.huntingtonbeachca.gov/files/finance/active-licenses-sorted-by-business-name.pdf';
const la='https://data.lacity.org/resource/6rrh-rzua.json?'+new URLSearchParams({
  $select:'business_name,city,naics,location_start_date',
  $where:"city='LOS ANGELES' AND (naics like '54%' OR naics like '52%' OR naics like '51%')",
  $order:'location_start_date DESC,location_account',$limit:'1000'
});
const schools=new Set([...fairs.flatMap(f=>f.names),...Object.values(merage).flat()].map(key));
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const corporate=n=>/\b(?:INC|LLC|LLP|CORP|INCORPORATED|CORPORATION|LTD)\.?$/i.test(n);
function signal(n,source,region,period,source_url,certified_lcas=null){
  const employer_name=clean(n);
  return {employer_key:key(employer_name),employer_name,source,region,period,source_url,certified_lcas,last_seen:day};
}
function unique(rows){
  const out=new Map();
  for(const r of rows){
    if(!r.employer_key || r.employer_name.length>250)continue;
    const id=JSON.stringify(r.platform?[r.platform,r.external_id]:[r.employer_key,r.source,r.region,r.period]);
    if(!out.has(id))out.set(id,r);
  }
  return [...out.values()];
}
function uci(){
  return unique(fairs.flatMap(f=>f.names.map(n=>signal(n,'uci_fair','UCI',f.period,f.url))));
}
function shortlist(rows){
  return unique(rows).sort((a,b)=>Number(schools.has(b.employer_key))-Number(schools.has(a.employer_key))).slice(0,100);
}
function losAngeles(data){
  return shortlist(data.filter(x=>x.city==='LOS ANGELES' && corporate(clean(x.business_name)) &&
    /^(51|52|54)/.test(x.naics) && x.location_start_date?.slice(0,10)<=day)
    .map(x=>signal(x.business_name,'la_city','Los Angeles','directory',la)));
}
function huntington(txt){
  if(!/Active Business Licenses Report/.test(txt))throw Error('Unexpected directory');
  // Fixed business-name column only. Never retain owner or address fields.
  const rows=[];
  for(const line of txt.split('\n')){
    if(!/^\s*[A-Z]\d{6}\s+\d\d\/\d\d\/\d{4}/.test(line.slice(96)))continue;
    const name=clean(line.slice(0,36));
    if(corporate(name) && line.slice(36,63).trim())rows.push(signal(name,'hb_city','Huntington Beach','directory',hb));
  }
  // Rotate through the directory over time, keeping campus matches first.
  const shift=Math.floor(Date.now()/86400000)*80 % Math.max(rows.length,1);
  return shortlist(rows.slice(shift).concat(rows.slice(0,shift)));
}
function latest(html){
  const url=html.match(/https:\/\/www\.dol\.gov\/media\/LCA_Disclosure_Data_FY\d{4}_Q[1-4]\.xlsx/g)?.sort().pop();
  if(!url)throw Error('Workbook format changed');
  return {url,period:url.match(/FY\d{4}_Q[1-4]/)[0]};
}
function lca(data,{period,url}){
  const out=[];
  for(const region of ['ORANGE','LOS ANGELES']){
    const rows=data.filter(([n,c])=>c===region && (corporate(n)||schools.has(key(n))||/UNIVERSITY|HOSPITAL|SCHOOL DISTRICT/.test(n)))
      .map(([n,c,count])=>signal(n,'dol_lca',c,period,url,count));
    out.push(...shortlist(rows));
  }
  return out;
}
function lead(platform,id,n,t,l){
  const employer_name=clean(n),title=clean(t),location=clean(l).replace(/^(hybrid work in |remote in )/i,'').replace(/(, CA)\b.*/,'$1');
  if(!key(employer_name)||!title||title.length>300||employer_name.length>250||location.length>120||
    !(place(location)||/^(Orange|Los Angeles) County, CA$/i.test(location)))return;
  const li=platform==='linkedin';
  return {platform,external_id:id,title,employer_name,employer_key:key(employer_name),location,
    evidence_type:li?'search_index':'search_card',last_seen:day,
    posting_url:li?'https://www.linkedin.com/jobs/view/'+id:'https://www.indeed.com/viewjob?jk='+id};
}
function indeed(html){
  const $=cheerio.load(html), rows=[];
  for(const el of $('.job_seen_beacon')){
    const a=$(el).find('[data-jk]').first(),id=a.attr('data-jk');
    if(!/^[a-f0-9]{16}$/.test(id))continue;
    rows.push(lead('indeed',id,$(el).find('[data-testid=company-name]').first().text(),a.text(),
      $(el).find('[data-testid=text-location]').first().text()));
  }
  return unique(rows.filter(Boolean));
}
function linkedin(results){
  const rows=[];
  for(const r of results){
    const id=r.url?.match(/^https:\/\/(?:www\.)?linkedin\.com\/jobs\/view\/(?:[^/?#]+-)?(\d{7,14})\/?(?:[?#].*)?$/)?.[1];
    if(!id)continue;
    const s=clean(cheerio.load(r.title||'').text()).replace(/\s*\| LinkedIn(?: Jobs)?$/i,'');
    const a=s.match(/^(.+?) hiring (.+) in ([^,]+, CA)$/i),b=s.match(/^(.+) at (.+?) — ([^,]+, CA)$/i);
    if(a||b)rows.push(lead('linkedin',id,a?a[1]:b[2],a?a[2]:b[1],(a||b)[3]));
  }
  return unique(rows.filter(Boolean));
}
function allowed(txt,url){
  return /^User-agent:/im.test(txt) && robots('https://www.indeed.com/robots.txt',txt).isAllowed(url,agent)===true;
}
function fairUpdates(html){
  const $=cheerio.load(html);
  const links=new Set();
  for(const el of $('a[href]')){
    try{
      const link=new URL($(el).attr('href'),'https://career.uci.edu/fairguide/');
      if(link.origin==='https://career.uci.edu' && /^\/wp-content\/uploads\/[\w/-]*fair[\w-]*\.pdf$/i.test(link.pathname)){
        const url=link.origin+link.pathname;
        if(!fairs.some(x=>x.url===url))links.add(url);
      }
    }catch{}
  }
  return [...links];
}
module.exports={fairUpdates,uci,losAngeles,huntington,latest,lca,indeed,linkedin,allowed,unique};

const run=(cmd,args)=>execFileSync(cmd,args,{env:{...Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|HTTPS_PROXY|HTTP_PROXY|ALL_PROXY|NO_PROXY|CURL_CA_BUNDLE|SSL_CERT_FILE)$/i.test(k))),LANG:'C.UTF-8'},timeout:180000,
  encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
function get(url,file){
  return run('curl',['-q','--proto','=https','--compressed','--fail','--silent','--max-time','120',
    '--max-filesize',file?'180000000':'14000000','-A',agent+'/1.0',...(file?['-o',file]:[]),url]);
}
async function indexed(city,term){
  const q='site:linkedin.com/jobs/view "'+city+'" '+term;
  const response=await fetch('https://api.search.brave.com/res/v1/web/search?'+new URLSearchParams({
    q,count:'20',country:'US',freshness:'pm',text_decorations:'false'
  }),{headers:{'X-Subscription-Token':process.env.BRAVE_SEARCH_API_KEY},redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Index unavailable');
  return linkedin((await response.json()).web?.results||[]);
}
async function main(){
  const save=process.argv.includes('--save');
  const db=save?require('@supabase/supabase-js').createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,
    {auth:{persistSession:false,autoRefreshToken:false}}):null;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'regional-'));
  let failures=0;
  const seen=new Set();
  async function processSource(name,fn,optional=false){
    try{
      const rows=await fn();
      if(rows===null)return;
      if(!rows.length||rows.length>500)throw Error('No usable records');
      const batch=rows.filter(r=>!r.platform || !seen.has(r.platform+r.external_id));
      if(db && batch.length){
        const jobs=!!batch[0].platform;
        const {error}=await db.from(jobs?'external_job_leads':'employer_signals').upsert(batch,{
          onConflict:jobs?'platform,external_id':'employer_key,source,region,period'});
        if(error){failures++;console.log(name,'database write failed',error.code);return;}
      }
      for(const r of batch)if(r.platform)seen.add(r.platform+r.external_id);
      console.log(name,batch.length,save?'saved/refreshed':'preview');
    }catch{
      console.log(name,'unavailable or empty. No records removed.');
      if(!optional)failures++;
    }
  }
  try{
    await processSource('UCI fairs',uci);
    try{
      const updates=fairUpdates(get('https://career.uci.edu/fairguide/'));
      for(const url of updates.slice(0,10))console.log('Review new UCI fair directory:',url);
      if(!updates.length)console.log('No new fair PDF linked from UCI guide');
    }catch{console.log('UCI guide unavailable. Using reviewed rosters.');}
    await processSource('LA City',()=>losAngeles(JSON.parse(get(la))));
    await processSource('Huntington Beach',()=>{
      const pdf=path.join(dir,'licenses.pdf');
      get(hb,pdf);
      return huntington(run('pdftotext',['-layout',pdf,'-']));
    });
    await processSource('DOL',async()=>{
      const info=latest(get('https://www.dol.gov/agencies/eta/foreign-labor/performance'));
      console.log('DOL release',info.period);
      if(db){
        const {data,error}=await db.from('employer_signals').select('period').eq('source','dol_lca').eq('period',info.period).limit(1);
        if(error)throw error;
        if(data.length){console.log('Release already imported');return null;}
      }
      const file=path.join(dir,'lca.xlsx');
      get(info.url,file);
      return lca(JSON.parse(run('python3',['regional-lca.py',file])),info);
    });
    const term=Number(day.slice(-2))%2?'analyst':'internship';
    const base='https://www.indeed.com';
    let rules='';
    try{rules=get(base+'/robots.txt');}catch{}
    if(!process.env.BRAVE_SEARCH_API_KEY)console.log('LinkedIn index disabled. No search key.');
    for(const city of ['Irvine, CA','Los Angeles, CA']){
      const url=base+'/jobs?'+new URLSearchParams({q:term,l:city});
      if(allowed(rules,url))await processSource('Indeed '+city,()=>indeed(get(url)),true);
      else console.log('Indeed skipped by robots check',city);
      if(process.env.BRAVE_SEARCH_API_KEY)await processSource('LinkedIn index '+city,()=>indexed(city,term),true);
      await new Promise(resolve=>setTimeout(resolve,2500));
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  if(failures)process.exitCode=1;
}
if(require.main===module)main().catch(()=>{console.error('Regional discovery failed');process.exitCode=1;});
