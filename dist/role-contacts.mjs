import {leadIndustry} from './lead-ranking.mjs';
import {normCompany} from './social-capital.mjs';

const canonical=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const identity=p=>canonical(p.name)+'|'+normCompany(p.company);
const linkedin=/^https:\/\/www\.linkedin\.com\/in\/[A-Za-z0-9_-]{1,100}$/;
const safeURL=s=>typeof s==='string'&&s.length<=512&&/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,24}\/[^\s\\<>"\u0000-\u001f]*$/.test(s);
const posting=s=>safeURL(s)&&/^https:\/\/(?:(?:job-)?boards\.greenhouse\.io|jobs\.(?:lever\.co|smartrecruiters\.com))\/.+/.test(s);
const validText=(s,max)=>typeof s==='string'&&s.trim()===s&&s.length<=max&&!/[\u0000-\u001f\u007f<>]/.test(s);
const school='University of California, Irvine';

// The Data API emits ISO timestamps. PostgreSQL also serialises UTC as
// a space-separated time with a +00 offset in direct SQL exports.
function expiry(value){
  if(typeof value!=='string')return NaN;
  const iso=value.replace(' ','T').replace(/([+-]\d\d)$/,'$1:00');
  if(!/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(iso))return NaN;
  const day=iso.slice(0,10);
  if(!Number.isFinite(Date.parse(day))||!new Date(day).toISOString().startsWith(day))return NaN;
  return Date.parse(iso);
}

function valid(p,now){
  if(!p||typeof p.id!=='string'||!/^net-[a-f0-9]{24}$/.test(p.id)||
    !['name','title','company'].every(k=>validText(p[k],180)&&p[k])||!validText(p.city,100)||
    typeof p.linkedin_url!=='string'||!linkedin.test(p.linkedin_url)||!safeURL(p.source_url)||
    typeof p.executive!=='boolean'||typeof p.uci_graduate!=='boolean'||
    !Array.isArray(p.scope_urls)||p.scope_urls.length>120||!p.scope_urls.every(posting)||
    !(expiry(p.expires_at)>now))return false;
  // Undated reviews may only apply to the original, explicitly scoped jobs.
  if(p.checked_on===null)return p.scope_urls.length>0;
  const day=p.checked_on;
  return typeof day==='string'&&/^20\d\d-\d\d-\d\d$/.test(day)&&Date.parse(day)<=now&&
    new Date(day).toISOString().startsWith(day);
}

// Accept only the member directory projection. Keep the original records,
// including their saved IDs and attribution, when two sources overlap.
export function roleContacts(base,rows,now=Date.now(),appearances=[]){
  if(!Array.isArray(rows)||!rows.length)return base;
  const ids=new Set(base.map(p=>p.id)),names=new Set(base.map(identity));
  const links=new Set(base.map(p=>p.linkedin?.url||p.sourceUrl||p.url||'').map(u=>u.toLowerCase().replace(/\/$/,'')));
  // Preserve dated interview evidence when the same source describes a past role.
  const past=new Set(appearances.map(a=>a.profile?.toLowerCase()+'|'+a.source));
  const result=[...base], batch=new Set(), conflicts=new Set();
  const candidates=rows.filter(p=>valid(p,now));
  for(const p of candidates){
    for(const key of [p.id,p.linkedin_url.toLowerCase(),identity(p)]){
      if(batch.has(key))conflicts.add(key);
      batch.add(key);
    }
  }
  for(const p of candidates){
    const {id,name,title,company,source_url:url,linkedin_url:link,executive,expires_at:expires}=p;
    const slug=link.toLowerCase(),key=identity(p);
    if(past.has(slug+'|'+url)||ids.has(id)||names.has(key)||links.has(slug)||[id,slug,key].some(k=>conflicts.has(k)))continue;
    const source='Professional source';
    result.push({id,name,title,company,type:'person',focus:title,directory:true,
      industry:leadIndustry({title,company,directory:true}),source,url,sourceUrl:url,
      lastChecked:p.checked_on||'',city:p.city==='Unknown'?'':p.city,state:'',region:'',school:'',
      linkedin:{label:'LinkedIn profile',url:link},education:p.uci_graduate?{schools:[school],url}:null,
      activity:source+' · '+title,relationship:'Professional profile',
      caution:'Confirm their current employer and role before reaching out.',
      v45:{executive,expires:new Date(expiry(expires)).toISOString(),scope:[...p.scope_urls]}});
  }
  return result;
}
