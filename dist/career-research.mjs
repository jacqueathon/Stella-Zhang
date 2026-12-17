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
const escapeText = value => String(value ?? '').replace(/[&<>"']/g,c => '&#' + c.charCodeAt(0) + ';');
const date = value => new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const sources = new Set(['harbingermotors','robinhood','figma','discord','reddit','rocketlab','thetradedesk','doordashusa']);

function encode(model, text) {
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

export async function searchBoards(model,profile,get=fetch,signal) {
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
  const shortlist=recommend(catalog,profile,Date.now(),15);
  const confirmed=await pool(shortlist,4,async ({job})=>{
    const row=await read(job.board,'/'+job.id.split(':')[1]);
    const detail=listing(job.board,job.company,row,new Date().toISOString());
    if(!detail || detail.id!==job.id || detail.title!==job.title || detail.url!==job.url ||
       typeof row.content!=='string' || !row.content.trim()) return null;
    // Treat descriptions as plain text only. No scripts, markup or URLs from them are rendered.
    const body=row.content.slice(0,100000).replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
      .replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').slice(0,6500).toLowerCase();
    const tokens=' '+words(job.title+' '+body).join(' ')+' ';
    detail.skills=model.skills.filter(s=>tokens.includes(' '+s+' '));
    detail.v=encode(model,(job.title+' ').repeat(8)+detail.skills.join(' ')+' '+body);
    return detail;
  });
  signal?.throwIfAborted();
  catalog.jobs=confirmed.filter(Boolean);
  catalog.unconfirmed=shortlist.length-catalog.jobs.length;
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

export function recommend(index, profile, now=Date.now(), limit=6) {
  const goal = profile.goal || '', skills = (profile.skills || []).map(s=>s.toLowerCase().trim()).filter(Boolean);
  const focus = profile.focus==='Career exploration' ? '' : profile.focus;
  const interests = [...new Set(words(goal).filter(w=>!filler.has(w)))];
  const focusWords = words(focus).filter(w=>!filler.has(w));
  const vector = [];
  for (const [tokens,weight] of [[interests,3],[focusWords,1], [words(skills.join(' ')),1.7]]) {
    for (const token of new Set(tokens)) {
      const projection = index.terms[token];
      if (Array.isArray(projection)) projection.forEach((v,i)=>vector[i]=(vector[i]||0)+v*weight);
    }
  }
  const norm = Math.hypot(...vector);
  const preferred = (profile.location||'').trim().toLowerCase();
  const candidates = [];
  for (const job of index.jobs) {
    if (!valid(job, now)) continue;
    const title = new Set(words(job.title));
    const overlap = interests.filter(w=>title.has(w));
    const shared = skills.filter(s=>job.skills.includes(s) || (words(s).length && words(s).every(w=>title.has(w))));
    const local = preferred && (regions[preferred]?.test(job.location) || job.location.toLowerCase().includes(preferred));
    const related = focusWords.filter(w=>title.has(w));
    const similarity = norm && job.v.length ? vector.reduce((sum,v,i)=>sum+v*job.v[i],0)/(norm*10000) : 0;
    const early = starter.test(job.title), experienced = senior.test(job.title);
    const wantsEarly = starter.test(goal) || Boolean(profile.graduation);
    if (!overlap.length && !shared.length && !related.length && similarity < 0.46) continue;
    if (interests.length && !overlap.length && !related.length && similarity < 0.2 && shared.length<2) continue;
    const score = similarity*5 + 2.2*overlap.length + 0.9*related.length + Math.min(shared.length,4)*1.15
      + (local?2:0) + (wantsEarly && early?2:0) - (experienced && !senior.test(goal)?(wantsEarly?4:1.5):0);
    if (!(score>0)) continue;
    const reasons = [];
    if (overlap.length) reasons.push('Goal terms in title: '+overlap.join(', '));
    if (shared.length) reasons.push('Skills mentioned: '+shared.join(', '));
    if (related.length && !overlap.length) reasons.push('Focus in title: '+related.join(', '));
    if (!reasons.length) reasons.push('Related posting language. No direct title or skill match.');
    if (local) reasons.push('Preferred area listed');
    if (early) reasons.push('Early-career wording in title');
    const cautions = [];
    if (experienced) cautions.push('Check seniority and experience requirements.');
    if (preferred && !local) cautions.push('Preferred location not confirmed.');
    if (profile.graduation && early) cautions.push('Check the graduation window for '+profile.graduation+'.');
    candidates.push({job,score,reasons,cautions});
  }
  candidates.sort((a,b)=>b.score-a.score || String(b.job.published||'').localeCompare(String(a.job.published||'')));
  const selected=[], employers=new Map(), seen=new Set();
  for (const result of candidates) {
    const key=result.job.company;
    const role=key+'|'+result.job.title.toLowerCase().trim();
    if (seen.has(role) || (employers.get(key)||0)>=Math.ceil(limit/3)) continue;
    seen.add(role);
    employers.set(key,(employers.get(key)||0)+1);
    selected.push(result);
    if(selected.length===limit) break;
  }
  return selected;
}

export function researchPanel(index,profile,now=Date.now()) {
  const e=escapeText;
  if(!index) return '<p class="subtitle">Could not reach the job boards. Check your connection and try again.</p>';
  const results=recommend(index,profile,now);
  const fresh=index.sources.filter(s=>s.checked && now-Date.parse(s.checked)>=0 && now-Date.parse(s.checked)<86400000);
  const missing=index.sources.length-fresh.filter(s=>!s.error).length;
  const empty = !fresh.length ? 'The last check has expired. Search again for current openings.'
    : index.unconfirmed && !index.jobs.length ? 'Could not verify any shortlisted postings. Please try again.'
    : 'No relevant openings found. Try a more specific goal or add skills.';
  const cards=results.map(({job,reasons,cautions})=>`<article class="panel research-card">
    <p class="eyebrow">${e(job.company)}</p><h3>${e(job.title)}</h3><p>${e(job.location)}</p>
    <p>${e(reasons.join(' · '))}</p>${cautions.length?'<p class="subtitle">'+e(cautions.join(' '))+'</p>':''}
    <small>${job.published?'Published '+e(job.published)+' · ':''}${job.cached?'Cached · ':''}Board checked ${e(date(job.checked))}</small>
    <a class="text-button" target="_blank" rel="noopener noreferrer" href="${e(job.url)}">View employer posting ↗</a></article>`).join('');
  return `<section class="career-research"><p class="eyebrow">CAREER ATLAS / EMPLOYER BOARDS</p>
  <h2>Openings for your goals</h2><p class="subtitle">${fresh.length} boards checked within 24 hours · ${missing?'Partial refresh. Some boards were unavailable. ':''}${index.unconfirmed ? index.unconfirmed+' shortlisted postings could not be confirmed. ':''}Confirm availability and eligibility on the employer’s page.</p>
  ${cards?'<div class="grid-3">'+cards+'</div>':'<p>'+empty+'</p>'}
  <details><summary>Sources and coverage</summary><ul>${index.sources.map(s=>`<li>${e(s.company)} · ${s.checked?e(date(s.checked))+' · '+e(s.count)+' listed':'no data'}${s.error?' · refresh failed':''}</li>`).join('')}</ul>
  <p>Ranked by similarity to posting text, title and skill matches, location and career stage. Coverage is limited to these boards. A listing is evidence of publication, not a guarantee of eligibility or hiring.</p></details></section>`;
}
