import {leadIndustry,employerIndustry} from './lead-ranking.mjs';
import {normCompany} from './social-capital.mjs';

// Only the operator-reviewed, signed-in table can supply these rows. Do not
// extend the automated directory publisher's or UCI archive's source policy.
const profile=/^https:\/\/www\.linkedin\.com\/in\/[A-Za-z0-9_-]{1,100}$/;
const portfolio=/^https:\/\/(?:github\.com\/[A-Za-z0-9-]+(?:\/[A-Za-z0-9-]+)?|(?:[a-z0-9-]+\.)+[a-z]{2,24}\/)$/;
const episode=/^https:\/\/(?:www\.lennysnewsletter\.com\/p|www\.cpgguys\.com|www\.buzzsprout\.com\/[0-9]+\/episodes|pwlcapital\.com)\/[A-Za-z0-9-]+\/?$/;
const identity=p=>p.name.normalize('NFKC').trim().toLowerCase()+'|'+normCompany(p.company);
function day(value){
  if(typeof value!=='string'||!/^20\d\d-\d\d-\d\d$/.test(value))return NaN;
  const time=Date.parse(value);
  return Number.isFinite(time)&&new Date(time).toISOString().startsWith(value)?time:NaN;
}

export function reviewedContacts(base,rows,today=new Date().toISOString().slice(0,10)){
  const directory=[...base], appearances=[];
  const ids=new Set(base.map(p=>p.id)), names=new Set(base.map(identity));
  const existing=new Set(base.map(p=>p.linkedin?.url?.toLowerCase()).filter(Boolean));
  const links=new Set(), conflicts=new Set(), now=day(today);
  const valid=(Array.isArray(rows)?rows:[]).filter(p=>{
    if(!p||!['name','title','company','topic','id','source_url','linkedin_url'].every(k=>
      typeof p[k]==='string' && p[k]===p[k].trim() && p[k] && p[k].length<=(k==='source_url'?350:180)))return false;
    const checked=day(p.checked_on);
    if(!/^net-[a-f0-9]{24}$/.test(p.id)||!profile.test(p.linkedin_url)||
      !(checked<=now && now-checked<=180*86400000))return false;
    if(p.kind==='speaker'){
      if(!episode.test(p.source_url)||!(day(p.event_date)<=checked && day(p.event_date)<now))return false;
    }else if(p.kind!=='portfolio'||p.event_date!==null||!portfolio.test(p.source_url))return false;
    const url=p.linkedin_url.toLowerCase();
    if(links.has(url))conflicts.add(url);
    links.add(url);
    return true;
  });
  for(const p of valid){
    const link=p.linkedin_url.toLowerCase();
    if(ids.has(p.id)||existing.has(link)||conflicts.has(link)||names.has(identity(p)))continue;
    ids.add(p.id);
    const {name,title,company,id,topic,source_url:url,checked_on:lastChecked}=p;
    if(p.kind==='speaker'){
      // Historical affiliations are never ranked as current team members.
      appearances.push({name,title,company,topic,source:url,day:p.event_date,profile:p.linkedin_url,
        industry:employerIndustry(company)||'Not classified',past:true,interview:true});
      continue;
    }
    names.add(identity(p));
    const source='Self-reported role';
    directory.push({id,name,title,company,type:'person',focus:topic,industry:leadIndustry({title,company,directory:true}),
      directory:true,selfReported:true,url,sourceUrl:url,source,lastChecked,school:'',region:'',city:'',state:'',
      linkedin:{label:'LinkedIn profile',url:p.linkedin_url},activity:source+' · '+topic,
      relationship:source,caution:'The author listed this role. Check their current position before reaching out.'});
  }
  return {directory,appearances};
}
