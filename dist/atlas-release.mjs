// Set only to a specific, audited batch at release. Never use URL or storage overrides.
export const releaseId = 'jobs-20261226-a';
let current = null;
export function configureRelease(read) {
  current = releaseId && typeof read === 'function' ? createReader(releaseId, read) : null;
}
export const releaseReader = () => current;

const fields = new Set(['pay','sponsorship','duty','qualification','skill']);
const plain = (s,max) => typeof s==='string' && s.trim() && s.length<=max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
function date(value) {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value &&
    Date.parse(value)<=Date.now();
}
async function jobExcerpts(row,description) {
  if(!row || row.status!=='approved' || !Array.isArray(row.evidence) ||
     !row.evidence.length || row.evidence.length>8 || !description) return null;
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(description));
  if(Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')!==row.description_sha256)return null;
  const seen=new Set(), groups={};
  for(const entry of row.evidence){
    const {field,quote}=entry||{};
    if(!fields.has(field)||!plain(quote,400)||quote.trim().length<12||!description.includes(quote))return null;
    if(seen.has(quote.trim()))continue;
    seen.add(quote.trim());
    (groups[field]??=[]).push(quote);
  }
  return groups;
}
function headlines(rows,name) {
  const seen=new Set(),items=[];
  for(const r of rows.slice(0,20)){
    if(r?.status!=='approved'||r.employer!==name||!plain(r.title,400)||!date(r.observed)||
       (r.published!=null&&!date(r.published))||!plain(r.url,2048))continue;
    let url;
    try { url=new URL(r.url); } catch { continue; }
    if(url.protocol!=='https:'||url.username||url.password)continue;
    url.hash='';
    if(seen.has(url.href)||seen.has(r.title.trim().toLowerCase()))continue;
    seen.add(url.href);seen.add(r.title.trim().toLowerCase());
    items.push({id:'Reviewed headline',heading:'Company news',fact:r.title,observed:r.observed,
      published:r.published??null,url:url.href,limitation:'Headline only. Check the linked article for context before drawing conclusions about hiring.'});
  }
  return items;
}

// Only request one listing or employer. No profile, CV or raw description leaves the page.
export function createReader(batch,read) {
  if(!batch||typeof read!=='function')return null;
  return async (kind,key,description,signal)=>{
    try {
      if(batch.startsWith('jobs-') && kind!=='job')return null;
      if(!['job','company'].includes(kind)||!plain(key,200)||signal?.aborted)return null;
      const timeout=AbortSignal.timeout(5000);
      const scoped=signal?AbortSignal.any([signal,timeout]):timeout;
      const response=await read({p_batch:batch,p_kind:kind,p_key:key},scoped);
      if(scoped.aborted||response?.batch!==batch||response.status!=='published'||
         response.kind!==kind||response.key!==key||!Array.isArray(response.rows))return null;
      if(kind==='company')return headlines(response.rows,key);
      return response.rows.length===1 ? await jobExcerpts(response.rows[0],description) : null;
    } catch {return null;}
  };
}
