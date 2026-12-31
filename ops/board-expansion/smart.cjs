'use strict';
// Public posting metadata only. Never use these cards as a substitute for
// detailed, authenticated collector saves. Reject partial or mixed boards.
const {setTimeout:wait}=require('node:timers/promises');
function check(ok){if(!ok)throw Error('Unexpected SmartRecruiters response');}
async function scan([employer,provider,token],read,region,pause=wait,now=Date.now()) {
  check(provider==='smartrecruiters' && /^[A-Za-z0-9_-]{1,100}$/.test(token));
  const base='https://api.smartrecruiters.com/v1/companies/'+token+'/postings';
  const jobs=[], seen=new Set();
  let total;
  do {
    if (seen.size) await pause(1000);
    const page=await read(base+'?country=us&region=CA&limit=100&offset='+seen.size);
    total??=page.totalFound;
    check(Number.isSafeInteger(total) && total>=0 && total<=2000 && page.totalFound===total &&
      page.offset===seen.size && Array.isArray(page.content) && page.content.length<=100 &&
      (total===0 || page.content.length>0) && seen.size+page.content.length<=total);
    for(const row of page.content){
      const id=String(row.id);
      check(/^\d{1,24}$/.test(id) && !seen.has(id) && row.company?.identifier===token &&
        typeof row.ref==='string' && row.ref.toLowerCase()===(base+'/'+id).toLowerCase());
      seen.add(id);
      const loc=row.location;
      if(row.visibility!=='PUBLIC'||row.active===false||loc?.country?.toLowerCase()!=='us'||
        !/^(CA|California)$/i.test(loc.region)||typeof loc.city!=='string'||!loc.city.trim()) continue;
      const stamp=Date.parse(row.releasedDate);
      if (!Number.isFinite(stamp) || stamp>now || now-stamp>180*86400000) continue;
      const location=loc.city.trim()+', CA', county=region(location);
      if (!county || typeof row.name!=='string'||!row.name.trim()||
        /\b(?:general application|join our talent community|expression of interest|talent pool|future opportunities|talent network)\b/i.test(row.name)) continue;
      jobs.push({employer,provider,id,title:row.name.trim(),location,county,
        url:'https://jobs.smartrecruiters.com/'+token+'/'+id});
    }
  } while(seen.size<total);
  return {listed:total,jobs};
}
module.exports={scan};
