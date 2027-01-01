import {conversationCue} from './network-evidence.mjs';
import {escapeHtml as esc} from './core.mjs';
import {companyLogo} from './company-logos.mjs';
import {employerIndustry} from './lead-ranking.mjs';
import {FUNCTIONS, LEVELS, classifyTitle} from './discovery-functions.mjs';

const PAGE = 12;
const profile = /^https:\/\/www\.linkedin\.com\/in\/[A-Za-z0-9_-]{1,100}$/;
const programme = /^https:\/\/(?:merage\.uci\.edu\/events\/20\d\d\/(?:0[1-9]|1[0-2])\/[A-Za-z0-9_-]{1,180}\.html|ics\.uci\.edu\/event\/[A-Za-z0-9_-]{1,180}\/)$/;
const normal = text => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
const iso = day => day.toISOString().slice(0,10);
const dateLabel = day => new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
function validDate(day){
  if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))return false;
  const parsed = new Date(day+'T00:00:00Z');
  return Number.isFinite(+parsed) && iso(parsed)===day;
}
function since(today){
  const dt = new Date(today+'T00:00:00Z'), month=dt.getUTCMonth();
  dt.setUTCFullYear(dt.getUTCFullYear()-5);
  if(dt.getUTCMonth()!==month)dt.setUTCDate(0);
  return iso(dt);
}
function archiveEntry(row, today, floor){
  const {event_date:day,checked_on:checked,source_url:source} = row;
  if(typeof source!=='string' || !programme.test(source) || !validDate(day) || !validDate(checked) ||
    day<floor || day>=today || checked<day || checked>today) return;
  if(source.includes('merage.uci.edu')){
    const stamp=source.match(/(?:^|[^0-9])(\d{6})\.html$/);
    if(!source.includes('/events/'+day.slice(0,7).replace('-','/')+'/') ||
      (stamp && stamp[1]!==day.slice(5,7)+day.slice(8)+day.slice(2,4)))return;
  }
  return {name:row.name,company:row.company,title:row.title,topic:row.topic,source,day,
    profile:row.linkedin_url,industry:employerIndustry(row.company)||'Not classified',past:true};
}

// Only prepared directory entries, dated interviews and reviewed programme rows can enter this list.
// A current record wins over historical roles. Never move a link to a different source.
export function discoverPeople(directory, archive, today=iso(new Date()), appearances=[]){
  const people=new Map(), profiles=new Map(), owners=new Map();
  function accept(person){
    if(!person || ![person.name,person.title,person.company,person.topic].every(x=>typeof x==='string' && x.trim() && x.length<=180))return;
    if(typeof person.source!=='string'||!/^https:\/\/[a-z0-9.-]+\/[^\s?#\\]*$/i.test(person.source))return;
    const key=normal(person.name)+'|'+normal(person.company);
    if(typeof person.profile==='string' && profile.test(person.profile)){
      const url=person.profile.toLowerCase();
      if(!profiles.has(key))profiles.set(key,new Set());
      if(!owners.has(url))owners.set(url,new Set());
      profiles.get(key).add(url);
      owners.get(url).add(key);
    }else person.profile=null;
    const prev=people.get(key);
    if(!prev || (prev.past===person.past && prev.day<person.day))people.set(key,person);
  }
  for(const p of directory){
    if(!p?.directory || p.own || !validDate(p.lastChecked) || p.lastChecked>today)continue;
    accept({directoryId:p.id,name:p.name,title:p.title,company:p.company,day:p.lastChecked,topic:p.focus,
      selfReported:p.selfReported,source:p.sourceUrl,profile:p.linkedin?.url,industry:p.industry,past:false});
  }
  const floor=since(today);
  for(const row of archive)if(row)accept(archiveEntry(row,today,floor));
  for(const p of appearances)if(p?.past&&p.interview&&validDate(p.day)&&p.day>=floor&&p.day<today)accept({...p});
  const result=[];
  for(const [key,p] of people){
    if(p.profile && (profiles.get(key).size!==1 || owners.get(p.profile.toLowerCase()).size!==1))p.profile=null;
    const {functions,level}=classifyTitle(p.title);
    result.push({...p,functions,level});
  }
  // Surface actionable links and practitioners before executive-only snapshots.
  const priority=p=>(p.profile?0:10)+(['Practitioners','Managers'].includes(p.level)?0:1);
  return result.sort((a,b)=>priority(a)-priority(b) || b.day.localeCompare(a.day) || a.name.localeCompare(b.name));
}

export function filterDiscovery(people,{fields=[],level='',source='',query='',direct=false,industry='',related=false}={}){
  const terms=normal(query).split(' ').filter(Boolean);
  return people.filter(p=>{
    if(related&&!p.cue)return false;
    if(fields.length && !p.functions.some(f=>fields.includes(f)))return false;
    if(level && p.level!==level || direct && !p.profile || industry && p.industry!==industry)return false;
    if(source && (source==='archive')!==p.past)return false;
    const text=normal([p.name,p.title,p.company,p.topic,p.industry,...p.functions].join(' '));
    return terms.every(term=>text.includes(term));
  });
}

// Supplement the shared catalogue only in Discovery. An event host is not the
// speaker's employer. Never infer a domain from the source URL or free text.
const employerDomains = new Map([
  ['Alteryx','alteryx.com'],
  ['Amyris','amyris.com'],
  ['Ayco','ayco.com'],
  ['CalMatters','calmatters.org'],
  ['Considine & Considine','cccpa.com'],
  ['Cotality','cotality.com'],
  ['Google','google.com'],
  ['Grant Thornton','grantthornton.com'],
  ['ITT Inc.','itt.com'],
  ['Johns Hopkins Bloomberg School of Public Health','publichealth.jhu.edu'],
  ['KFF Health News','kffhealthnews.org'],
  ['Kaiser Permanente','healthy.kaiserpermanente.org'],
  ['Life-Assist','life-assist.com'],
  ['Masimo','masimo.com'],
  ['Mattel','corporate.mattel.com'],
  ['Mehlman Consulting','mehlmanconsulting.com'],
  ['MemorialCare','memorialcare.org'],
  ['Modern Woodmen of America','modernwoodmen.org'],
  ['New York University','nyu.edu'],
  ['SAP','sap.com'],
  ['Skyline Investors','skylineinv.com'],
  ['Social Media Examiner','socialmediaexaminer.com'],
  ['Southern California Permanente Medical Group','permanente.org'],
  ['Stanford University','stanford.edu'],
  ['Tradeoffs','tradeoffs.org'],
  ['UC Irvine Paul Merage School of Business','merage.uci.edu'],
  ['UC Irvine School of Medicine','medschool.uci.edu'],
  ['University of California','universityofcalifornia.edu'],
  ['University of California, Irvine','uci.edu'],
  ['Western Digital','westerndigital.com'],
  ['Your Local Epidemiologist','yourlocalepidemiologist.substack.com']
]);

// These domains returned generic globe images with successful HTTP responses.
// Keep local assets and their fallback initials independent of user input.
const localMarks=new Map([
  ['Hyundai Capital America',['hyundai-capital','HC']],
  ['Metropolitan Water District of Southern California',['metropolitan-water','MW']],
  ['National Academy for State Health Policy',['nashp','NA']],
  ['Rockwell Automation',['rockwell-automation','RA']],
  ['US Army',['us-army','UA']]
]);
function discoveryLogo(company){
  const mark=localMarks.get(company);
  if(!mark)return companyLogo(company,employerDomains.get(company));
  const [file,initials]=mark;
  const wide=file==='hyundai-capital';
  return '<span class="company-logo company-mark'+(wide?' nd-wordmark':'')+'" aria-hidden="true">'+
    '<span class="company-initials">'+initials+'</span>'+
    '<img class="company-mark-image" src="/discovery-logos/'+file+'.png" alt="" width="'+(wide?76:36)+'" height="36" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>';
}

const external=(url,label,style='')=>'<a class="'+style+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>';
export function discoveryCard(p){
  const search='https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords:p.name+' '+p.company});
  const source=(p.interview?'Role at interview · ':p.past?'Role at event · ':
    p.selfReported?'Self-reported · checked ':'Source checked ')+dateLabel(p.day);
  const direct=typeof p.profile==='string' && profile.test(p.profile);
  return '<article class="card nd-card">'+
    '<div class="nd-caption">'+esc(source)+'</div><h3>'+esc(p.name)+'</h3>'+
    '<div class="nd-employer">'+discoveryLogo(p.company)+
      '<p>'+esc(p.title)+'<br><strong>'+esc(p.company)+'</strong></p></div>'+
    '<div class="nd-tags">'+[...p.functions,...(p.level==='Unspecified'?[]:[p.level])].map(f=>'<span>'+esc(f)+'</span>').join('')+'</div>'+
    (p.cue?'<details class="nd-cue"><summary>Ask about '+esc(p.cue.label)+'</summary><p>'+esc(p.cue.reason)+'</p><p>'+esc(p.cue.question)+'</p></details>':'')+
    '<div class="nd-evidence">'+external(p.source,p.topic)+'</div>'+
    external(direct?p.profile:search,direct?'LinkedIn profile':'Search LinkedIn',direct?'btn linkedin-button':'btn outline')+
    (p.directoryId?'<button class="text-button" data-action="person" data-id="'+esc(p.directoryId)+'">Plan a conversation</button>':'')+
    '<button class="text-button" data-action="discovery-task" data-title="'+esc(p.title)+'" data-company="'+esc(p.company)+'" data-name="'+esc(p.name)+'"'+(p.cue?' data-question="'+esc(p.cue.question)+'"':'')+'>Plan a follow-up</button>'+
    '</article>';
}

function select(label,key,options){
  return '<label>'+label+'<select name="'+key+'">'+options.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('')+'</select></label>';
}
const choices=list=>list.map(v=>[v,v]);
function controls(hasEvidence){
  return '<div class="nd-intro"><h2>Discover people</h2><p>Choose one or more fields to meet people across employers. No saved job or LinkedIn upload needed.</p></div>'+
    '<form class="nd-controls" aria-label="Find people by career function">'+
    '<fieldset><legend>Career functions</legend><div class="nd-chips">'+FUNCTIONS.map(f=>
      '<button type="button" aria-pressed="false" data-field="'+esc(f)+'">'+esc(f)+'</button>').join('')+'</div></fieldset>'+
    '<div class="nd-filters"><label>Search<input name="query" type="search" maxlength="100" placeholder="Name, role or company"></label>'+
    select('Career level','level',[['','All levels'],...choices(LEVELS)])+
    select('Employer industry','industry',[['','All industries']])+
    select('Source','source',[['','All sources'],['directory','Directory'],['archive','Past programmes']])+
    '</div><div class="nd-choices"><label><input type="checkbox" name="direct"> Direct LinkedIn profiles only</label>'+
    (hasEvidence?'<label><input type="checkbox" name="related"> Roles related to my skills and experience</label>':'')+
    '<button type="button" class="text-button" data-clear>Clear filters</button></div></form>'+
    '<p class="nd-note"></p><p class="nd-count" role="status"></p><div class="nd-results"></div>'+
    '<button type="button" class="btn outline" data-more hidden>Show more people</button>';
}

// One session, one additional read on the first visit. No jobs, imported contacts or AI calls.
export function createDiscovery(readArchive,readInterviews=()=>[],readTopics=()=>[]){
  let root, directory=[], archive=[], state='idle', people=[], limit=PAGE;
  let filters={fields:[]};
  function render(){
    if(!root?.isConnected)return;
    const matches=filterDiscovery(people,filters);
    const notes={loading:'Loading past programmes…',unavailable:'University programmes are unavailable. Other sources are still shown.',
      ready:'Past programmes show roles at the time of the event. Check current roles before reaching out.'};
    root.querySelector('.nd-note').textContent=notes[state]||'';
    root.querySelector('.nd-count').textContent=matches.length+(matches.length===1?' person':' people')+
      ' · '+matches.filter(p=>p.profile).length+' with direct LinkedIn links';
    root.querySelector('.nd-results').innerHTML=matches.length ? matches.slice(0,limit).map(discoveryCard).join('') :
      '<p>'+(people.length?'No matches. Try a different field or clear the filters.':state==='loading'?'Looking for contacts…':'No contacts are available right now.')+'</p>';
    root.querySelector('[data-more]').hidden=matches.length<=limit;
    for(const chip of root.querySelectorAll('[data-field]'))chip.setAttribute('aria-pressed',String(filters.fields.includes(chip.dataset.field)));
  }
  function update(entries){
    directory=entries;
    if(!root?.isConnected)return;
    const topics=readTopics();
    people=discoverPeople(directory,archive,undefined,readInterviews()).map(person=>{
      const cue=conversationCue(topics,person);
      return cue?{...person,cue}:person;
    });
    const industries=[...new Set(people.map(p=>p.industry).filter(Boolean))].sort();
    const picker=root.querySelector('[name=industry]');
    picker.innerHTML='<option value="">All industries</option>'+industries.map(v=>'<option>'+esc(v)+'</option>').join('');
    picker.value=filters.industry||'';
    render();
  }
  function mount(node,entries,shortcut){
    if(shortcut==='peer'||shortcut==='direct'){
      filters=shortcut==='peer'?{fields:[],level:'Practitioners'}:{fields:[],direct:true};
      limit=PAGE;
    }
    root=node;
    root.innerHTML=controls(readTopics().length>0);
    const form=root.querySelector('form');
    form.onsubmit=e=>e.preventDefault();
    for(const key of ['query','level','source'])form.elements[key].value=filters[key]||'';
    form.elements.direct.checked=!!filters.direct;
    if(form.elements.related)form.elements.related.checked=!!filters.related;
    form.oninput=()=>{
      if(node!==root)return;
      for(const key of ['query','level','source','industry'])filters[key]=form.elements[key].value;
      filters.direct=form.elements.direct.checked;
      filters.related=!!form.elements.related?.checked;
      limit=PAGE;
      render();
    };
    root.onclick=e=>{
      if(node!==root)return;
      const b=e.target.closest('button');
      if(!b||b.dataset.action)return;
      if(b.hasAttribute('data-more'))limit+=PAGE;
      else{
        limit=PAGE;
        if(b.hasAttribute('data-clear')){
          filters={fields:[]};
          form.reset();
        }else if(b.dataset.field){
          const f=b.dataset.field;
          filters.fields=filters.fields.includes(f)?filters.fields.filter(v=>v!==f):[...filters.fields,f];
        }
      }
      render();
    };
    if(state==='idle'){
      state='loading';
      Promise.resolve().then(()=>root ? readArchive() : []).then(rows=>{
        if(!root || !Array.isArray(rows))throw Error('Archive unavailable');
        archive=rows;
        state='ready';
      }).catch(()=>{state='unavailable';}).finally(()=>update(directory));
    }
    update(entries);
  }
  return {mount,update,dispose(){root=null;directory=[];archive=[];people=[];filters={fields:[]};}};
}
