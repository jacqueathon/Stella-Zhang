import {networkEvidence,conversationCue,roleTopics} from './network-evidence.mjs';
import {leadershipSources} from './directory-source-policy.mjs';
import {normCompany} from './social-capital.mjs';
import {mentionsSchool} from './account/schools.mjs';
import {roleContactFit} from './role-contact-fit.mjs';
import {classifyTitle} from './discovery-functions.mjs';
import {aiMatch,leadIndustry,strongMatchPoints} from './lead-ranking.mjs';

const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const groupPatterns=[
 ['marketing',/\b(marketing|growth|public affairs|communications?|campaigns?|brand|social media|advertising|seo)\b/],
 ['finance',/\b(finance|financial|investment|accounting|banking|treasury|credit|fintech)\b/],
 ['analytics',/\b(analytics|data|sql|business intelligence|statistics|machine learning)\b/],
 ['engineering',/\b(software|developer|engineering|cloud|programming)\b/],
 ['security',/\b(cybersecurity|information security|cyber|infosec)\b/],
 ['operations',/\b(operations|logistics|supply chain|procurement|quality)\b/],
 ['healthcare',/\b(health|medical|healthcare|clinical|pharma|hospital)\b/],
 ['talent',/\b(human resources|talent|recruiting|recruiter)\b/],
 ['gaming',/\b(gaming|games?|esports)\b/]
];
// Additional fields use Discovery's title rules. Only existing, reviewed
// role scores can produce an AI reason. Keep broad 'analyst' out of scoring.
const additionalFields=new Set(['Sales','Consulting','Product & design','Education & research','Legal & policy']);
function groups(s){
  const value=norm(s);
  const existing=groupPatterns.filter(([,pattern])=>pattern.test(value)).map(([name])=>name);
  return existing.concat(classifyTitle(s).functions.filter(f=>additionalFields.has(f)).map(f=>f.toLowerCase()));
}
const knownRelationships=new Set(['Met at an event','Colleague or former colleague','Recruiter I spoke with','Friend or family']);

const tokens=s=>new Set(norm(s).split(' ').filter(w=>w.length>3&&!/^(business|career|exploration|manager|director|senior|role|jobs|company|chief|officer|vice|president|work|with|analyst|team|internship|associate|student|professional|from|operations?)$/.test(w)));
const key=p=>norm(p.name)+'|'+normCompany(p.company);
// Review exact public identities and degree evidence. Never infer from employment.
const degrees = new Map([
  ['net-decd536fdcccb41f499d8c90', {
    name:'Sherry Main',company:'University of California, Irvine',
    schools:['University of California, Irvine','University of California, Davis'],
    url:'https://merage.uci.edu/events/2023/04/API-Initiative-The-Unspoken-Rules-Conversation-with-Merage-School-Alumni-041323.html'
  }],
  ['net-48187842d6eeb031e3c01f8f', {
    name:'RJ Scaringe',company:'Rivian',schools:['Massachusetts Institute of Technology'],
    url:'https://meche.mit.edu/news-media/alumni-profile-rj-scaringe-sm-%E2%80%9907-phd-%E2%80%9809'
  }]
]);

// Old snapshots may still show their source. Only the current publisher's
// leadership pages and event programmes can supply direct profile links.
function directoryLinkedIn(row,leadership){
  const speaker=row.kind==='speaker'&&/^https:\/\/(?:ics\.uci\.edu\/event\/[^/?#\s]+\/?|merage\.uci\.edu\/events\/20\d{2}\/\d{2}\/[^/?#\s]+\.html)$/.test(row.source_url);
  const url=row.linkedin_url;
  if((speaker||(row.kind==='leadership'&&leadership))&&typeof url==='string'&&
     /^https:\/\/www\.linkedin\.com\/in\/[A-Za-z0-9_-]{1,100}$/.test(url)){
    return {label:'LinkedIn profile',url};
  }
  const query=new URLSearchParams({keywords:row.name+' '+row.company});
  return {label:'Search LinkedIn',url:'https://www.linkedin.com/search/results/people/?'+query};
}

export function directoryPeople(base,rows){
  const seen=new Set(base.map(key)), result=[...base];
  for(const row of rows){
    if(!/^net-[a-f0-9]{24}$/.test(row.id)||!['name','company','title','topic','source_url','school','checked_on'].every(k=>typeof row[k]==='string'))continue;
    const leadership=Object.hasOwn(leadershipSources,row.source_url)&&leadershipSources[row.source_url]===row.company;
    if(!leadership&&!/^https:\/\/(www\.edwards\.com|www\.ingrammicro\.com|ics\.uci\.edu|merage\.uci\.edu|sites\.uci\.edu|infosec-conferences\.com|www\.socialmediaexaminer\.com)\//.test(row.source_url)||seen.has(key(row)))continue;
    seen.add(key(row));
    const candidate=degrees.get(row.id);
    const education=candidate?.name===row.name&&candidate.company===row.company?candidate:null;
    const speaker=row.kind==='speaker', source=speaker?'Event programme':'Organisation leadership';
    result.push({id:row.id,type:'person',name:row.name,title:row.title,company:row.company,
      focus:row.topic,industry:leadIndustry({title:row.title,company:row.company,directory:true}),school:row.school,education,
      url:row.source_url,sourceUrl:row.source_url,source,lastChecked:row.checked_on,linkedin:directoryLinkedIn(row,leadership),
      activity:source+' · '+row.topic,caution:'Check current role and affiliation at the source.',
      relationship:source,city:'',state:'',region:'',directory:true});
  }
  return result;
}

export function prioritise(people,profile,saved=[],live=[],today=Date.now(),ratings=undefined){
  const topics=networkEvidence(profile);
  const target=[profile.roles,profile.focus,profile.goal,...(profile.skills||[])].join(' ');
  const directions=groups(target), terms=tokens(target), industries=groups(profile.industries);
  const employerMap=jobs=>new Map(jobs.filter(j=>j?.company).slice().reverse().map(j=>[normCompany(j.company),j]));
  const savedBy=employerMap(saved), liveBy=employerMap(live);
  const savedFields=groups(saved.map(j=>j.title).join(' '));
  const liveFields=groups(live.map(j=>j.title).join(' '));
  // An employer alone is insufficient evidence for a role-specific suggestion.
  // The first role at an employer might not be the one this contact fits.
  const relatedJob=(person,jobs)=>jobs.find(job=>roleContactFit(job,person,profile.university,today));
  return people.filter(p=>!p.v45||Date.parse(p.v45.expires)>today).map(person=>{
    const company=normCompany(person.company);
    const job=person.v45?relatedJob(person,saved):company&&savedBy.get(company);
    const match=person.v45?relatedJob(person,live):company&&liveBy.get(company);
    // A saved relationship label and the employer's industry are not job titles.
    const evidence=[person.title,person.own?'':person.focus].join(' ');
    const fields=groups(evidence), reasons=[];
    let points=0;
    function add(value,why){points+=value;reasons.push(why);}
    const known=person.own&&knownRelationships.has(person.met);
    const introduced=person.own&&person.met==='Introduced by someone';
    if(known)add(30,'You already know them');
    if(introduced)add(30,'Introduced by someone');
    // Credit the employer once, with the user's saved role taking precedence.
    if(job)add(36,'Saved job · '+job.title);
    else if(match)add(32,'Live match · '+match.title);
    const shared=fields.find(g=>directions.includes(g));
    const keyword=[...tokens(evidence)].find(t=>terms.has(t));
    const cue=conversationCue(topics,person);
    // A reviewed work example can supply a missing link. Do not count the
    // same profile signal twice or turn a related tool into a strong lead.
    if(shared||keyword)add(22,'Profile overlap · '+(shared||keyword));
    else if(cue)add(cue.exact?16:8,cue.reason);
    const related=fields.find(g=>groups([job?.title,match?.title].join(' ')).includes(g));
    if(related)add(12,'Role overlap · '+related);
    if(!job&&!match&&!person.v45){
      const similarSaved=fields.find(g=>savedFields.includes(g));
      const similarLive=fields.find(g=>liveFields.includes(g));
      if(similarSaved)add(10,'Same field as a saved role · '+similarSaved);
      else if(similarLive)add(7,'Same field as a live match · '+similarLive);
    }
    const school=[person.school,...(person.education?.schools||[])].find(s=>s&&mentionsSchool(s,profile.university||'')&&
      (!person.v45||mentionsSchool(profile.university,s)));
    if(school)add(15,'Education · '+school);
    const sector=groups(evidence+' '+person.industry).find(g=>industries.includes(g));
    if(sector&&!shared)add(8,'Industry · '+sector);
    if([person.city,person.region].some(x=>norm(x)&&norm(x)===norm(profile.location)))add(4,'Location · '+profile.location);
    const rated=aiMatch(person,directions,ratings);
    if(rated)add(rated.points,`Networking AI · ${rated.label} role for ${rated.field}`);
    // An employer, its sector and a location alone cannot establish a strong connection.
    if(!(known||introduced||shared||keyword||related||school||rated))points=Math.min(points,strongMatchPoints-1);
    if(person.v45?.executive){
      // Leadership remains searchable without outranking a relevant colleague.
      points=0;
      reasons.splice(0,reasons.length,'Leadership profile · For company research');
    }
    const stale=!(Date.parse(person.lastChecked)<=today && today-Date.parse(person.lastChecked)<120*86400000);
    return {...person,priority:{...(cue?{topics:roleTopics(topics,person.title),cue}:{}),points:stale?Math.floor(points/2):points,reasons,stale}};
  }).sort((a,b)=>b.priority.points-a.priority.points||a.name.localeCompare(b.name));
}

export function savedRoles(leads,record){
  return Object.entries(leads||{}).filter(([,v])=>v?.type==='job'&&v.stage!=='Completed')
    .map(([id,v])=>v.posting||record(id)).filter(j=>j?.company&&j.title);
}
