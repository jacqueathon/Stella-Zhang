import {rating} from '../../role-outlook.mjs';

const percentage=new Intl.NumberFormat('en-GB',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2});
export const probabilityText=p=>Number.isFinite(p)&&p>=0&&p<=1?percentage.format(p):'—';

export const steps={
 index:['Index history','Import new source references and regional observations. Existing records are retained.','23 18 * * *','Daily 18:23'],
 fetch:['Fetch next file','Request one eligible archive file. Storage, retry and rate limits still apply.','7 * * * *','Hourly at :07'],
 parse:['Process file','Parse the waiting file and record matching postings. An invalid response can mark the file as failed.','11 * * * *','Hourly at :11'],
 forecast:['Refresh forecasts','Rebuild the model for all employers and replace the current forecast snapshot. This can change published probabilities.','46 18 * * *','Daily 18:46']
};
export const labels={collect:'Needs history',process:'Awaiting processing',ready:'Ready for scoring',published:'Forecast available',partial:'Partial forecast',check:'Check forecast'};
export const levels={validated:'Validated',experimental:'Experimental',missing:'Missing',unknown:'Unavailable'};
export const period=q=>'Q'+(1+Math.floor((Number(q.slice(5,7))-1)/3))+' '+q.slice(0,4);
export function timeline(anchor,history){
 if(!anchor||history===undefined)return [];
 const last=Number(anchor.slice(0,4));
 const counts=new Map((history??[]).map(x=>[x.q,x.ads]));
 return [last-2,last-1,last].map(year=>({
  year,quarters:['01','04','07','10'].map(month=>{
   const q=year+'-'+month+'-01';
   return {q,ads:q>anchor?null:counts.get(q)??0,current:q===anchor};
  })
 }));
}
export function build(data,curated){
 const feed=data.outlook;
 const age=Date.parse(data.checked)-Date.parse(feed?.as_of);
 const fresh=Array.isArray(feed?.rows)&&age>=-300000&&age<=72*3600000;
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'numeric',year:'numeric'}).formatToParts(new Date(fresh?feed.as_of:data.checked));
 const val=k=>Number(parts.find(p=>p.type===k).value);
 const year=Math.max(2027,val('year')+Number(val('month')>=10));
 const companies=data.companies.map(c=>{
   const quarters=[1,2,3,4].map(q=>{
    const row=curated?.[c.name.trim().toLowerCase()]?.[q];
    if(rating(row,year,q)!=='Unrated')return {level:'validated',p:row.probability};
    const candidates=fresh?feed.rows.filter(r=>r.employer===c.name&&r.year===year&&r.quarter===q):[];
    const sample=candidates[0];
    if(candidates.length===1&&Number.isSafeInteger(sample.samples)&&sample.samples>0&&Number.isFinite(sample.probability)&&sample.probability>=0&&sample.probability<=1){
      const passed=sample.validation==='prospective-v1'&&Date.parse(sample.issued_at)<=Date.parse(feed.as_of);
      return {level:passed?'validated':'experimental',p:sample.probability,samples:sample.samples};
    }
    return {level:!fresh||!curated||candidates.length?'unknown':'missing'};
   });
   const gaps=c.periods.filter(x=>!x.ads).map(x=>period(x.q));
   const enough=c.periods.length===4&&!gaps.length;
   const changed=c.periods.some(x=>x.changed);
   const available=quarters.filter(x=>x.p!=null).length;
   const unknown=quarters.some(x=>x.level==='unknown');
   const stage=!enough?'collect':changed?'process':unknown?'check':available===4?'published':available?'partial':'ready';
   const reasons=[];
   if(gaps.length)reasons.push('No eligible local professional postings for '+gaps.join(', ')+'. More history is needed for a new score.');
   if(changed)reasons.push('Posting volume or category breadth differs from the last model run. The next successful run will recheck this evidence.');
   if(unknown)reasons.push('Some results cannot be verified. Check the feed age, quarterly records and the validated file.');
   if(enough&&!changed&&!unknown&&available<4)reasons.push('History meets the four-quarter requirement. Missing estimates can reflect an unissued horizon or insufficient comparable outcomes. Check the activity log.');
   if(available)reasons.push(available+' of 4 estimates available. Experimental values have not passed prospective validation.');
   return {...c,years:timeline(data.anchor,c.history),gaps,enough,changed,available,stage,quarters,reasons,providers:[...new Set([...Object.keys(c.archives).map(x=>x.replace(/^professional\//,'')),...Object.keys(c.sources)])]};
 });
 return {year,companies,fresh};
}
export function matches(c,{company,level,source,stage}){
 return (!company||company===c.name)&&(!level||c.quarters.some(x=>x.level===level))&&
  (!source||(source==='none'?!c.providers.length:c.providers.includes(source)))&&
  (!stage||(stage==='enough'?c.enough:stage==='changed'?c.changed:c.stage===stage));
}
export function failure(code){
 if(!code)return '';
 if(code==='http-403'||code==='http-429')return 'Access refused or rate limited. The collector waits at least 24 hours.';
 if(code==='parse-23514')return 'A data constraint rejected the file. Check posting and observation dates before retrying.';
 if(code.startsWith('parse-'))return 'Unexpected file format. Check the source schema.';
 if(code==='http-timeout')return 'Download timed out. Check the next scheduled retry.';
 if(code.startsWith('http-'))return 'Download or file-size check failed. Review the source response.';
 return code;
}

export function requestStatus(code){
 if(code==='empty')return 'No match in this sample';
 if(code==='captured')return 'References found';
 if(code==='waiting')return 'Response pending';
 if(code==='queued')return 'Queued';
 if(code==='size-limit')return 'Response outside size limits';
 if(['http-403','http-429'].includes(code))return 'Access or rate limit. Source paused for at least 24 hours.';
 if(code.startsWith('http-'))return 'Request failed ('+code.slice(5)+'). Coverage unknown.';
 return failure(code);
}
