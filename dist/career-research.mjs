import {postingText} from './match-description.mjs';
import {matchDetails} from './job-detail.mjs';
import {firstStep,jobPath} from './job-path.mjs';
import {historyBadge} from './h1b.mjs';
import {historyBonus} from './career-history.mjs';

// Display only. Keep the original document out of ranking, saved jobs and
// downstream tools. The entry expires with its in-memory search result.
const descriptions=new WeakMap();
// Keep optional résumé signals private to this search and this profile instance.
const histories=new WeakMap();

// Query a public Python-trained index locally. No profile or identity is sent to employers.
const words = value => String(value || '').toLowerCase().match(/[a-z][a-z0-9]+/g) || [];
const filler = new Set('and the with for job jobs role work career looking want become seeking find entry level new graduate position internship interested explore using into near california remote'.split(' '));
const regions = {
  'orange county': /orange county|garden grove|irvine|costa mesa|newport beach|anaheim|santa ana|tustin|huntington beach|fullerton|orange, ca/i,
  'los angeles county': /los angeles|long beach|el segundo|torrance|hawthorne|santa monica|culver city|pasadena|burbank/i,
  'inland empire': /inland empire|riverside|ontario, ca|san bernardino|rancho cucamonga|redlands|corona, ca/i
};
const senior = /\b(senior|sr|director|principal|staff|head of|vp|lead|manager|chief)\b/i;
const starter = /\b(intern(ship)?|graduate|junior|entry.level|early career|associate)\b/i;
// These words occur across disciplines. Keep them useful for an exact title,
// but don't let "intern" plus a preferred city outweigh the student's field.
const broad = new Set('analyst associate specialist coordinator intern junior senior assistant manager lead director engineer internal staff product'.split(' '));
// "Staff accountant" and "product manager" are occupations, not a request
// for senior positions. Avoid treating these as proof of seniority.
const seniorTitle = text=>senior.test(String(text||'').replace(/\b(?:staff accountant|product manager)\b/gi,' '));
const titleForms = new Map(Object.entries({
  financial:'finance', accountant:'accounting', auditor:'audit', designer:'design'
}));
const titleTerm = word=>titleForms.get(word) || word;
const escapeText = value => String(value ?? '').replace(/[&<>"']/g,c => '&#' + c.charCodeAt(0) + ';');
const date = value => new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
export const monthLabel = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
  ? new Date(value+'-01T00:00:00Z').toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'}) : value;
const sources = new Set(['harbingermotors','robinhood','figma','discord','reddit','rocketlab','thetradedesk','doordashusa']);

export function encode(model, text) {
  const vector = [];
  const counts = new Map();
  for (const token of words(text)) counts.set(token, (counts.get(token)||0)+1);
  for (const [word,count] of counts) {
    const weights=model.terms[word];
    if (Array.isArray(weights)) weights.forEach((v,i)=>vector[i]=(vector[i]||0)+v*(1+Math.log(count)));
  }
  const norm=Math.hypot(...vector)||1;
  return vector.map(x=>10000*x/norm);
}

async function pool(items, size, work) {
  const output=[];
  let pos=0;
  async function worker(){
    while(pos<items.length) {
      const i=pos++;
      try {output[i]=await work(items[i]);} catch {output[i]=null;}
    }
  }
  await Promise.all(Array.from({length:size},worker));
  return output;
}

function listing(board, company, row, checked) {
  const id=String(row?.id);
  if (!/^\d+$/.test(id) || typeof row.title!=='string' || !row.title.trim() ||
      typeof row.location?.name!=='string' || typeof row.absolute_url!=='string') return null;
  if (row.first_published && !(Date.parse(row.first_published)<=Date.parse(checked))) return null;
  const job={board,company,id:board+':'+id,title:row.title.trim().slice(0,200),
    location:row.location.name.slice(0,500),url:row.absolute_url,checked,
    published:row.first_published?.slice(0,10),deadline:row.application_deadline,skills:[]};
  return valid(job,Date.parse(checked)) ? job : null;
}

export async function searchBoards(model,profile,get=fetch,signal,history) {
  const read=async (board,id='')=>{
    signal?.throwIfAborted();
    const timeout=AbortSignal.timeout(12000);
    const response=await get('https://boards-api.greenhouse.io/v1/boards/'+board+'/jobs'+id,
      {cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
       signal:signal?AbortSignal.any([timeout,signal]):timeout});
    if(!response.ok) throw Error('Board unavailable');
    return response.json();
  };
  const boards=Object.entries(model.boards).filter(([key])=>sources.has(key)||key==='sofi'||key==='airbnb');
  const pages=await pool(boards,4,async ([board,company])=>{
    const data=await read(board), checked=new Date().toISOString();
    const jobs=data.jobs.map(row=>listing(board,company,row,checked)).filter(Boolean);
    if(data.jobs.length && !jobs.length) throw Error('No usable records');
    for(const job of jobs) job.v=encode(model,job.title);
    return {jobs,checked};
  });
  signal?.throwIfAborted();
  if(!pages.some(Boolean)) throw Error('No sources available');
  const summary=boards.map(([,company],i)=>({company,checked:pages[i]?.checked,
    count:pages[i]?.jobs.length||0,error:!pages[i]}));
  const catalog={terms:model.terms,jobs:pages.flatMap(page=>page?.jobs||[]),sources:summary};
  const shortlist=selectMatches(catalog,profile,Date.now(),15,true);
  const confirmed=await pool(shortlist,4,async ({job})=>{
    const row=await read(job.board,'/'+job.id.split(':')[1]);
    const detail=listing(job.board,job.company,row,new Date().toISOString());
    if(!detail || detail.id!==job.id || detail.title!==job.title || detail.url!==job.url ||
       typeof row.content!=='string' || !row.content.trim()) return null;
    // Treat descriptions as plain text only. No scripts, markup or URLs from them are rendered.
    const body=row.content.slice(0,100000).replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
      .replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').slice(0,6500).toLowerCase();
    const tokens=' '+words(skillText(job.title+' '+body,job.company)).join(' ')+' ';
    detail.skills=model.skills.filter(s=>tokens.includes(' '+s+' '));
    detail.signals=postingSignals(detail,body);
    detail.excerpt=body;
    descriptions.set(detail,row.content);
    detail.v=encode(model,(job.title+' ').repeat(8)+detail.skills.join(' ')+' '+body);
    return detail;
  });
  signal?.throwIfAborted();
  catalog.jobs=confirmed.filter(Boolean);
  catalog.unconfirmed=shortlist.length-catalog.jobs.length;
  const bonus=historyBonus(history,model,encode);
  if(bonus) histories.set(catalog,{profile,bonus});
  return catalog;
}
function valid(job, now) {
  const age = now - Date.parse(job.checked);
  if (!(age >= 0 && age < 86400000) || (job.deadline && !(Date.parse(job.deadline)>now))) return false;
  try {
    const url = new URL(job.url), [board,id] = job.id.split(':');
    if (url.protocol!=='https:' || url.username || url.password || !/^\d+$/.test(id)) return false;
    const ids = url.searchParams.getAll('gh_jid');
    if (url.hash || /[\s\\]/.test(job.url) || ids.length>1 || (ids.length && ids[0]!==id)) return false;
    const path = url.pathname.replace(/\/$/,'');
    if (board==='sofi') return ['sofi.com','www.sofi.com'].includes(url.host) && path==='/careers/job/'+id;
    if (board==='airbnb') return url.host==='careers.airbnb.com' && path==='/positions/'+id && ids[0]===id;
    return sources.has(board) && ['boards.greenhouse.io','job-boards.greenhouse.io'].includes(url.host)
      && path==='/'+board+'/jobs/'+id;
  } catch {return false;}
}

// "Excel at problem solving" is not a spreadsheet requirement.
export function skillText(text,company=''){
  // Remove only mentions of the audience or team. Another clause can
  // independently ask for leadership experience in the same posting.
  const cleaned=text.replace(/\bexcel\s+at\b/gi,' ')
    .replace(/\bleadership\s+teams?\b/gi,' ')
    .replace(/\b(to\s+(?:stakeholders\s+and\s+)?(?:(?:the|senior|executive|company)\s+){0,2})leadership\b(?!\s+(?:skills|experience|development|training)\b)/gi,'$1 ');
  // A Figma employer introduction isn't evidence of tool proficiency.
  // Keep explicit usage, including lists of design tools.
  if(!/^figma$/i.test(company))return cleaned;
  const toolUse=/\b(?:use|using|in|with|like|such as|including|tools?:|skills?:)\s+figma\b(?!['’]s|\s+(?:employees|teams|products|designers))|\bfigma\s+(?:skills|proficiency|experience|plugins|prototypes)\b/i;
  if(toolUse.test(cleaned.replace(/&#(?:39|x27);|&apos;/gi,"'")))return cleaned;
  return cleaned.replace(/\bfigma\b/gi,' ');
}

// A comma separates cities, but a trailing state code qualifies the preceding city.
const states={
  al:'alabama',ak:'alaska',az:'arizona',ar:'arkansas',ca:'california',co:'colorado',ct:'connecticut',
  de:'delaware',dc:'district of columbia',fl:'florida',ga:'georgia',hi:'hawaii',id:'idaho',il:'illinois',
  in:'indiana',ia:'iowa',ks:'kansas',ky:'kentucky',la:'louisiana',me:'maine',md:'maryland',ma:'massachusetts',
  mi:'michigan',mn:'minnesota',ms:'mississippi',mo:'missouri',mt:'montana',ne:'nebraska',nv:'nevada',
  nh:'new hampshire',nj:'new jersey',nm:'new mexico',ny:'new york',nc:'north carolina',nd:'north dakota',
  oh:'ohio',ok:'oklahoma',or:'oregon',pa:'pennsylvania',ri:'rhode island',sc:'south carolina',
  sd:'south dakota',tn:'tennessee',tx:'texas',ut:'utah',vt:'vermont',va:'virginia',wa:'washington',
  wv:'west virginia',wi:'wisconsin',wy:'wyoming'
};
const stateByName=new Map(Object.entries(states).map(([code,name])=>[name,code]));
function preferredAreas(value){
  const areas=[];
  for(const part of value.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean)){
    const last=areas.at(-1);
    const code=Object.hasOwn(states,part)?part:stateByName.get(part);
    if(last && code && !Object.hasOwn(states,last.city) && !last.state){
      last.state=code;
    }else areas.push({city:part});
  }
  return areas;
}

function matchesArea({city,state},location,raw){
  if(Object.hasOwn(regions,city))return regions[city].test(raw);
  const name=words(city).join(' ');
  if(!name)return false;
  if(!state)return location.includes(' '+name+' ');
  return location.trim()===name || [state,states[state]].some(s=>location.includes(' '+name+' '+s+' '));
}

// Use explicit posting language for preferences. Missing evidence never disqualifies a role.
function postingSignals(job,body='') {
  const headline=job.title+' '+job.location;
  const text=headline+' '+body;
  const signals=new Set();
  if (/\bintern(ship)?s?\b/i.test(job.title)) signals.add('Internship');
  if (/\bco[- ]?op\b/i.test(job.title)) signals.add('Co-op');
  if (/\b(new grad(uate)?|university grad(uate)?|recent grad(uate)?)\b/i.test(job.title)) signals.add('New graduate');
  if (/\b(junior|entry.level|early career)\b/i.test(job.title) || signals.has('New graduate')) signals.add('Entry level');
  if (seniorTitle(job.title)) signals.add('Experienced');
  for (const [label,pattern] of [['Part-time',/\bpart[- ]time\b/i],['Full-time',/\bfull[- ]time\b/i]]) {
    if (pattern.test(text)) signals.add(label);
  }
  const positiveModes=s=>s
    .replace(/\b(?:not|no|non)[ -](?:(?:a|an|fully) )*(?:remote|hybrid|on[- ]?site)\b/gi,' ')
    .replace(/\b(?:remote|hybrid|on[- ]?site)(?: work| working| arrangements?)? (?:is |are )?(?:not (?:available|offered|permitted|allowed)|unavailable)\b/gi,' ');
  const modeHeadline=positiveModes(headline);
  const modeText=modeHeadline+' '+positiveModes(body);
  if (/\bhybrid\b/i.test(modeText)) signals.add('Hybrid');
  else if (/\bremote\b/i.test(modeHeadline) || /\b(fully remote|remote[- ]first|remote (role|position))\b/i.test(modeText)) signals.add('Remote');
  else if (/\bon[- ]?site\b/i.test(modeText)) signals.add('On-site');
  return [...signals];
}

export {valid as validLiveJob};
export function recommend(index, profile, now=Date.now(), limit=6) {
  return selectMatches(index,profile,now,limit,false);
}

function mentionsSkill(job,title,skill) {
  return job.skills.includes(skill) || (words(skill).length && words(skill).every(w=>title.has(w)));
}

function selectMatches(index,profile,now,limit,checkingDetails) {
  const goal = profile.goal || '', skills = (profile.skills || []).map(s=>s.toLowerCase().trim()).filter(Boolean);
  const focus = profile.focus==='Career exploration' ? '' : profile.focus;
  const targetTitles = new Set(String(profile.roles||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean));
  const targets = [...new Set(words(profile.roles).filter(w=>!filler.has(w)))];
  const interests = [...new Set(words(goal).filter(w=>!filler.has(w) && !targets.includes(w)))];
  const industries = words(profile.industries).filter(w=>!filler.has(w));
  const focusWords = words(focus).filter(w=>!filler.has(w));
  const wantsEarly = profile.opportunity!=='Experienced' &&
    (starter.test(goal) || Boolean(profile.graduation) || ['Internship','Co-op','Entry level','New graduate'].includes(profile.opportunity));
  const wantsSenior = profile.opportunity==='Experienced' || seniorTitle(goal) || seniorTitle(profile.roles);
  const targetPhrases=[...targetTitles].map(s=>words(s).filter(w=>!filler.has(w) && !starter.test(w)).map(titleTerm));
  const vector = [];
  for (const [tokens,weight] of [[targets,4],[interests,3],[focusWords,1],[industries,1.4],
      [words(skills.join(' ')),1.7],[words(profile.degree),0.8],[words(profile.experience),0.25]]) {
    for (const token of new Set(tokens)) {
      const projection = index.terms[token];
      if (Array.isArray(projection)) projection.forEach((v,i)=>vector[i]=(vector[i]||0)+v*weight);
    }
  }
  const norm = Math.hypot(...vector);
  const preferred = preferredAreas(profile.location||'');
  const history = histories.get(index);
  const candidates = [];
  for (const job of index.jobs) {
    if (!valid(job, now)) continue;
    const title = new Set(words(job.title));
    // Score a title term once per signal and cite the actual posting wording.
    const forms = new Map([...title].map(word=>[titleTerm(word),word]));
    const matched = tokens=>[...new Set(tokens.map(w=>forms.get(titleTerm(w))).filter(Boolean))];
    const target = matched(targets);
    const overlap = matched(interests).filter(w=>!target.includes(w));
    const shared = skills.filter(s=>mentionsSkill(job,title,s));
    const location=' '+words(job.location).join(' ')+' ';
    const local = preferred.some(area=>matchesArea(area,location,job.location));
    const signals=job.signals || postingSignals(job,job.excerpt);
    const typeMatch=signals.includes(profile.opportunity), modeMatch=signals.includes(profile.mode);
    // "Product design" is not evidence of a product management focus.
    const related = /^product management$/i.test(focus)
      ? (job.title.match(/\bproduct (?:management|manager)\b/i)?.slice(0,1) || [])
      : matched(focusWords);
    if(title.has('ux') && /\buser experience\b/i.test(focus))related.push('UX');
    if(focusWords.includes('cybersecurity') && !title.has('cybersecurity')){
      const cyber=job.title.match(/\b(information security|security analyst|cyber risk|security operations|security engineer|security scientist)\b/i);
      if(cyber) related.push(cyber[0]);
    }
    const similarity = norm && job.v.length ? vector.reduce((sum,v,i)=>sum+v*job.v[i],0)/(norm*10000) : 0;
    const experienced = seniorTitle(job.title), early = starter.test(job.title) && !experienced;
    if (!target.length && !overlap.length && !shared.length && !related.length && similarity < 0.46) continue;
    if ((interests.length || targets.length) && !target.length && !overlap.length && !related.length && similarity < 0.2 && shared.length<2) continue;
    const exact = targetTitles.has(job.title.toLowerCase().trim());
    const normalizedTitle = ' '+words(job.title).map(titleTerm).join(' ')+' ';
    const fullTarget = targetPhrases.some(phrase=>phrase.length>=2 && normalizedTitle.includes(' '+phrase.join(' ')+' '));
    const specific = exact || fullTarget || target.some(w=>!broad.has(w));
    const aligned = specific || related.length || shared.length>=2 || (!focusWords.length && !targets.length);
    // Full-time is a schedule, not evidence of suitable seniority. Don't let
    // logistical bonuses lift an explicitly senior role above entry options.
    const tooSenior = wantsEarly && !wantsSenior && experienced && /\b(senior|sr|principal|director|vp|chief|staff)\b/i.test(job.title);
    const wrongStage = signals.includes('Internship') && !typeMatch &&
      ['Entry level','New graduate','Full-time','Experienced'].includes(profile.opportunity) &&
      !exact && !/\bintern(ship)?\b/i.test(profile.roles);
    const preferences = (local?2:0) + (typeMatch?4:0) + (modeMatch?2.5:0) + (wantsEarly && early?2:0);
    const titleBonus = fullTarget && (profile.opportunity!=='Internship' || typeMatch) ? 5 : 0;
    const titleHits = fullTarget || exact ? target.length : target.filter(w=>!starter.test(w)).length;
    const relevance = similarity*5 + (exact?3.5:0) + titleBonus + 3.5*titleHits*(specific?1:0.3) + 2.2*overlap.length
      + (related.length?3+0.9*related.length:0) + Math.min(shared.length,4)*1.15;
    let score = tooSenior || wrongStage ? relevance*0.25 : relevance + preferences*(aligned?1:0.25)
      - (experienced && !wantsSenior?(wantsEarly?4:1.5):0);
    if (!(score>0)) continue;
    // Preserve the title-first shortlist and existing eligibility and stage checks.
    if (history?.profile===profile && aligned && !tooSenior && !wrongStage && (!experienced || wantsSenior)) {
      // A full-time internship can match the schedule but still be the wrong stage.
      const placement = signals.includes('Internship') || signals.includes('Co-op');
      if (!placement || !profile.opportunity || ['Internship','Co-op'].includes(profile.opportunity)) {
        score += history.bonus(job);
      }
    }
    const reasons = [];
    if (exact) reasons.push('Target title: '+job.title);
    else if (target.length) reasons.push('Target title terms: '+target.join(', '));
    if (overlap.length) reasons.push('Goal terms in title: '+overlap.join(', '));
    if (shared.length) reasons.push('Skills mentioned: '+shared.join(', '));
    if (related.length && !overlap.length && !target.length) reasons.push('Focus in title: '+related.join(', '));
    if (!reasons.length) reasons.push('Related posting language. No direct title or skill match.');
    if (local) reasons.push('Preferred area listed');
    if (typeMatch) reasons.push('Role wording: '+profile.opportunity);
    if (modeMatch) reasons.push('Work arrangement mentioned: '+profile.mode);
    if (early && !typeMatch) reasons.push('Early-career wording in title');
    const cautions = [];
    if (experienced) cautions.push('Check seniority and experience requirements.');
    if (/\b(?:ph\.?\s?d|doctoral)\b/i.test(job.title)) cautions.push('Check doctoral degree or enrollment requirements.');
    if (targetPhrases.length && !fullTarget && !exact && targetPhrases.every(phrase=>phrase.length>=2))
      cautions.push('Related result. Check how the responsibilities compare with your target title.');
    if (preferred.length && !local) cautions.push('Preferred location not confirmed.');
    if (profile.mode && !modeMatch) cautions.push('Check whether '+profile.mode.toLowerCase()+' work is available.');
    if (profile.opportunity && !typeMatch) cautions.push('Confirm role type: '+profile.opportunity+'.');
    if (profile.availability) cautions.push('Confirm a start date from '+monthLabel(profile.availability)+'.');
    if (profile.graduation && early) cautions.push('Check the graduation window for '+monthLabel(profile.graduation)+'.');
    candidates.push({job,score,reasons,cautions});
  }
  candidates.sort((a,b)=>b.score-a.score || String(b.job.published||'').localeCompare(String(a.job.published||'')));
  const selected=[], employers=new Map(), seen=new Set(), ids=new Set(), alternatives=[];
  const add=result=>{
    const key=result.job.company;
    if((employers.get(key)||0)>=Math.ceil(limit/3))return;
    employers.set(key,(employers.get(key)||0)+1);
    selected.push(result);
  };
  for (const result of candidates) {
    if(ids.has(result.job.id))continue;
    ids.add(result.job.id);
    const key=result.job.company;
    const role=key+'|'+result.job.title.toLowerCase().trim();
    if(seen.has(role)){
      if(checkingDetails)alternatives.push(result);
      continue;
    }
    seen.add(role);
    add(result);
    if(selected.length===limit) break;
  }
  // Distinct titles get first choice. Use spare verification slots for other
  // requisitions: their descriptions can reveal a better location or work mode.
  for(const result of alternatives){
    if(selected.length===limit)break;
    add(result);
  }
  return selected;
}

function matchEvidence(job,profile,reason) {
  const title=new Set(words(job.title));
  const skills=(profile.skills||[]).filter(s=>s.trim() && mentionsSkill(job,title,s.toLowerCase().trim()));
  const evidence=skills.length
    ? '<span>Skills mentioned</span>'+escapeText(skills.slice(0,3).join(' · '))+(skills.length>3?' +'+(skills.length-3):'')
    : '<span>Why it fits</span>'+escapeText(reason);
  return '<p class="match-evidence">'+evidence+'</p>';
}

export function researchPanel(index,profile,now=Date.now(),withCoach=false,bookmark,matchHeader,{compact=false,checked=''}={}) {
  const e=escapeText;
  const browse='<button type="button" class="text-button" data-action="jobtab" data-tab="feed">Browse Explore jobs</button>';
  if(!index) return '<p class="subtitle">Could not reach the job boards. Check your connection and try again.</p>'+browse;
  const results=recommend(index,profile,now);
  const fresh=index.sources.filter(s=>s.checked && now-Date.parse(s.checked)>=0 && now-Date.parse(s.checked)<86400000);
  const missing=index.sources.length-fresh.filter(s=>!s.error).length;
  const empty = !fresh.length ? 'The last check has expired. Search again for current openings.'
    : index.unconfirmed && !index.jobs.length ? 'Could not verify any shortlisted postings. Please try again.'
    : 'No relevant openings on the boards checked. Try a different goal or browse the wider catalogue in Explore jobs.';
  const cards=results.map(({job,reasons,cautions})=>{
    const stamp=(job.published?'Published '+job.published+' · ':'')+(job.cached?'Cached · ':'')+'Board checked '+date(job.checked);
    const header=matchHeader?.(job,bookmark,stamp);
    const source=descriptions.get(job);
    return `<article class="panel research-card" data-match-id="${e(job.id)}">
    ${header||`<p class="eyebrow">${e(job.company)}</p><p>${e(job.location)}</p>`}
    ${compact?matchEvidence(job,profile,reasons[0]):''}<details class="z-match" data-match-url="${e(job.url)}"><summary>${header?'Job brief':e(job.title)+' <span>Job brief</span>'}</summary>
    <section class="role-read-status" data-role-state role="status"></section>
    <section data-role-summary></section>
    ${firstStep}
    ${header?'':historyBadge(job.company)}
    <p><strong>Why it fits the shortlist</strong> · ${e(reasons.join(' · '))}</p>${cautions.length?'<p class="subtitle">'+e(cautions.join(' '))+'</p>':''}
    ${header?'':'<small>'+e(stamp)+'</small>'}
    <div data-role-body>${source?matchDetails(postingText(source)):''}</div>
    ${jobPath(job,`<a class="text-button" target="_blank" rel="noopener noreferrer" href="${e(job.url)}">View employer posting ↗</a>
    ${withCoach?`<button class="btn outline" data-action="coach" data-tool="role" data-id="${e(job.id)}">Prepare for this role</button>`:''}`)}
    </details>
    ${header?'':bookmark?.(job)||''}</article>`;
  }).join('');
  const heading=compact ? (results.length===1?'1 match':results.length+' matches') : 'Roles to consider';
  const compare=compact
    ? '<button class="btn outline coach-button" data-action="coach" data-tool="patterns" aria-label="Compare skills across matches">Compare skills<span> across matches</span></button>'
    : '<button class="btn outline coach-button" data-action="coach" data-tool="patterns">Compare skills across matches</button>';
  return `<section class="career-research"><p class="eyebrow">Z2.0ai · MATCHES</p>
  <h2>${heading}</h2><p class="subtitle">${compact&&checked?'Last checked '+e(checked)+' · ':''}${fresh.length} boards checked within 24 hours${compact?'. ':' · '}${missing?'Partial refresh. Some boards were unavailable. ':''}${index.unconfirmed ? index.unconfirmed+' shortlisted postings could not be confirmed. ':''}Confirm availability and eligibility on the employer’s page.</p>
  ${withCoach && results.length>1?compare:''}
  ${cards?'<div class="grid-3">'+cards+'</div>':'<p>'+empty+'</p>'+browse}
  <details><summary>Sources and coverage</summary><ul>${index.sources.map(s=>`<li>${e(s.company)} · ${s.checked?e(date(s.checked))+' · '+e(s.count)+' listed':'no data'}${s.error?' · refresh failed':''}</li>`).join('')}</ul>
  <p>Ranked by similarity to posting text, title and skill matches, location and career stage. Coverage is limited to these boards. A listing is evidence of publication, not a guarantee of eligibility or hiring.</p></details></section>`;
}
