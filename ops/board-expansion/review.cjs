'use strict';
// Extra board formats for the isolated preview only. Existing save adapters stay unchanged.
const {region,vacancy,requireValid}=require('../../collectors/hydrastack/expansion.cjs');
const smart=require('./smart.cjs');
const interest=/\b(?:general (?:submission|application|interest|inquir(?:y|ies))s?|interest form|join (?:our|the) (?:talent|candidate)|talent (?:pipeline|network|community|pool)|expression of interest|future (?:opportunit(?:y|ies)|openings?|roles?|positions?|consideration)|hiring for future|submit (?:a|your) (?:resume|cv)|open application|internal (?:applicants |candidates )?only|employees only|drop a resume|general consideration|general internship application|what['’]s your passion|apply here)\b/i;
function local(label, address) {
  if (address && /^(United States(?: of America)?|US|USA)$/i.test(address.addressCountry)
      && /^(CA|California)$/i.test(address.addressRegion) && typeof address.addressLocality==='string') {
    const city=address.addressLocality.trim()+', CA';
    if (region(city)) return city;
  }
  if(typeof label!=='string')return label;
  if(region(label))return label;
  for(const part of label.split(/;|\s+or\s+/i)){
    const val=part.trim().replace(/\s+\((?:on[ -]?site|hybrid)\)$/i,'').replace(/^United States,\s*California,\s*([^,]+)$/i,'$1, CA')
      .replace(/^([^,]+),\s*(?:CA|California),\s*US$/i,'$1, CA')
      .replace(/^(?:Hot Topic|BoxLunch) HQ - (City of Industry, (?:California|CA))$/i,'$1')
      .replace(/^.*?,\s*([^,]+),\s*(CA|California)\.? \d{5}(?:-\d{4})?$/i,'$1, $2')
      .replace(/^([^,]+),\s*(CA|California)\.? \d{5}(?:-\d{4})?$/i,'$1, $2');
    if(region(val)) return val;
  }
  return label;
}
function review(board,row) {
  const [,provider,token]=board;
  if (row.active===false || row.isListed===false || interest.test(row.text||row.title||''))return;
  const label=row.categories?.location||row.location?.name||row.location;
  const location=local(label,provider==='ashby'?row.address?.postalAddress:null);
  if(typeof location==='string' && !region(location))return;
  const copy={...row,location};
  if(row.categories)copy.categories={...row.categories,location};
  if(provider==='greenhouse'){
    const url=new URL(row.absolute_url);
    requireValid(!url.username&&!url.password);
    const id=String(row.id);
    const legacy=url.origin==='https://boards.greenhouse.io' && url.pathname==='/'+token+'/jobs/'+id;
    const neros=token==='nerostechnologies' && url.origin==='https://www.neros.tech' &&
      url.pathname==='/role' && url.search==='?gh_jid='+id;
    if(legacy||neros){
      // Check the same posting identity as a standard Greenhouse listing. Keep the original employer URL.
      requireValid(!url.searchParams.has('gh_jid')||url.searchParams.get('gh_jid')===id);
      copy.absolute_url='https://job-boards.greenhouse.io/'+token+'/jobs/'+id;
      const result=vacancy(board,copy);
      if(result)result.url=url.origin+url.pathname+(neros?url.search:'');
      return result;
    }
  }
  return vacancy(board,copy);
}
function reviewPage(board,rows){
  requireValid(rows.length<=5000 && rows.every(x=>x?.id) && new Set(rows.map(x=>String(x.id))).size===rows.length);
  return rows.map(row=>review(board,row)).filter(Boolean);
}
async function smartPage(board,read){
  const result=await smart.scan(board,read,region);
  result.jobs=result.jobs.filter(j=>!interest.test(j.title));
  return result;
}
module.exports={local,reviewPage,smartPage,interest};
