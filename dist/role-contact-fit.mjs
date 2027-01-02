import {normCompany} from './social-capital.mjs';
import {mentionsSchool} from './account/schools.mjs';
import {functionsFor,specialtyMismatch} from './role-contact-functions.mjs';

const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
const stateNames='Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia'.toLowerCase().split('|');
const codes='al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc'.split(' ');
const states = new Map(stateNames.map((s,i)=>[s,codes[i]]));
const state = s => states.get(s) || (codes.includes(s)?s:null);
function places(value){
  const result=[];
  for (const entry of norm(value).replace(/\((?:hybrid|onsite|on-site|remote)\)/g,'').split(/\s+or\s+|[;|/]/)){
    const parts=entry.split(',').map(norm).filter(x=>x&&!/^(?:united states(?: of america)?|usa|us|hybrid|remote)$/.test(x));
    for(let i=0;i<parts.length;i++){
      let city=parts[i],region=state(parts[i+1]);
      if(region)i++;
      else if(codes.includes(city.slice(-2))&&city.at(-3)===' '){
        region=city.slice(-2);city=city.slice(0,-3).trim();
      }
      if(city && (region || !state(city)))result.push({city,region});
    }
  }
  return result;
}
export function placeFor(a,b){
  if([a,b].some(x=>!norm(x)||/\b(?:unknown|remote|nationwide|unspecified)\b|^n\/a$/i.test(x)))return 'unknown';
  const left=places(a),right=places(b);
  if(!left.length||!right.length)return 'unknown';
  return left.some(x=>right.some(y=>x.city===y.city&&(!x.region||!y.region||x.region===y.region)))?'same':'other';
}

function level(t){
  if(/\b(?:chief|vice president|vp|svp|head of|president|executive director|managing director)\b/i.test(t))return 5;
  if(/\b(?:senior director|sr\.? director|group director)\b/i.test(t))return 4;
  if(/\bdirector\b/i.test(t))return 3;
  if(/\b(?:senior manager|sr\.? manager|group manager)\b/i.test(t))return 2;
  if(/\b(?:manager|supervisor|team lead|team leader)\b/i.test(t))return 1;
  return 0;
}
function manager(p){
  const t=norm(p.title);
  if(/\b(?:individual contributor|project manager|program manager|product manager|product marketing manager|portfolio manager|account manager|client relationship manager|partner manager|manager,? (?:product|program|project) management)\b/.test(t))return false;
  return /\b(?:director|manager|supervisor|team lead|team leader)\b/.test(t);
}
const specific=['marketing','product','finance','growth','analytics','brand','consumer','strategy','sales','digital','software','engineering','data','field','investment','media','design','payroll','acquisition','operations','supply','chain','business','financial','corporate','avionics','ai','ml'];
const tokens=t=>new Set(norm(t).split(/[^a-z0-9]+/).filter(v=>specific.includes(v)));
const executive=/\b(?:chief|ceo|cto|cfo|cro|coo|cmo|cio|chro|cpo|cso|evp|avp|svp|vp|president|founder|managing director|head of|general manager|chairman|chairwoman|chairperson|ciso|cdo|cbo|clo|executive director|chair|cofounder)\b/i;
const recruiting=/\b(?:talent acquisition|recruiter|recruitment|recruiting|campus sourcer)\b/i;
const reasons={
  manager:'Possible department manager', alumni:'Shared university',
  peer:'Possible department colleague', recruiter:'Recruiting contact'
};
const weights={manager:80,alumni:60,peer:40,recruiter:25};

// Score only contacts admitted by the separate signed-in directory reader.
// Restricted research applies to exact posting URLs, never to a job title,
// company alone or a position in a search result. No hiring assignment is known.
export function roleContactFit(job,person,school='',now=Date.now()){
  const employer=normCompany(job?.company), meta=person?.v45;
  if(!employer || employer!==normCompany(person?.company) || !norm(job.title) || !norm(person.title) ||
     !person.id || meta?.executive!==false || executive.test(person.title) ||
     !Number.isFinite(now) || typeof meta.expires!=='string' || !(Date.parse(meta.expires)>now) ||
     !Array.isArray(meta.scope))return null;
  if(meta.scope.length && (typeof job.url!=='string' || !/^https:\/\/\S+$/.test(job.url) ||
     !meta.scope.includes(job.url)))return null;

  // Only the adapter's confirmed degree list can establish this connection.
  // Matching both ways avoids a partial name such as "University of California".
  const schools=person.education?.schools;
  const education=Array.isArray(schools)&&typeof school==='string'&&school&&schools.find(s=>
    typeof s==='string'&&mentionsSchool(s,school)&&mentionsSchool(school,s));
  const personal=functionsFor(person.title);
  const shared=functionsFor(job.title).filter(field=>personal.includes(field));
  const related=shared.length>0&&!specialtyMismatch(shared[0],person.title,job.title);
  const place=placeFor(person.city,job.location);
  const recruiter=recruiting.test(person.title);
  const possibleManager=related&&!recruiter&&manager(person)&&level(person.title)>level(job.title)&&place!=='other';
  const kind=possibleManager?'manager':education?'alumni':recruiter?'recruiter':related?'peer':null;
  if(!kind)return null;

  const words=tokens(person.title);
  const common=[...tokens(job.title)].filter(term=>words.has(term));
  const score=weights[kind]+(education&&related?2:0)+Math.min(3,common.length)+
    (meta.scope.length?2:0)+(place==='same'?4:place==='other'?-2:0);
  return {kind,reason:reasons[kind],score,education:education||'',shared:related?shared:[],place};
}
