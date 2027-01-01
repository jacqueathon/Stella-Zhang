import {escapeHtml as esc} from './core.mjs';

// Enable only after the authenticated, read-only RPC passes isolation tests.
export const v11Enabled = false;
const ttl = 300_000;
const fields = ['context','fit','strategy','question'];

function approved(row, owner, id, hash, now, rpc) {
  if (rpc === 'z11_role_beta' && row?.scope !== 'role') return null;
  if (row?.version !== 11 || row.status !== 'approved' || row.owner_id !== owner ||
      row.listing_id !== id || row.description_sha256 !== hash) return null;
  const reviewed = Date.parse(row.reviewed_at);
  const expires = Date.parse(row.expires_at);
  if (!(reviewed <= now && expires > now)) return null;
  const result = {role:row.scope==='role',day:new Date(reviewed).toISOString().slice(0,10),
    until:Math.min(now + ttl, expires)};
  for (const field of fields) {
    const text = row[field] ?? '';
    if (typeof text !== 'string' || text.length > (field === 'question' ? 400 : 2200)) return null;
    result[field] = text.trim();
  }
  return result.context && result.question.endsWith('?') ? result : null;
}

// One cache per dashboard mount. A miss never queues work or contacts Ollama.
export function createReader(client, owner, active, now = Date.now, rpc = 'z11_reviewed_reading') {
  const cache = new Map();
  return async function read(id, description) {
    if (!owner || !active() || !id || !description) return null;
    try {
      const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(description));
      const hash = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      if (!active()) return null;
      const key = JSON.stringify([id,hash]);
      let entry = cache.get(key);
      if (!entry || entry.until <= now()) {
        const signal = AbortSignal.timeout(2500);
        const pending = client.rpc(rpc,{
          p_listing_id:id, p_description_sha256:hash
        }).abortSignal(signal);
        const timeout = new Promise(resolve=>signal.addEventListener('abort',()=>resolve(null),{once:true}));
        entry = {until:now()+ttl, promise:Promise.race([pending,timeout])
          .then(res=>res && !res.error && active() ? approved(res.data,owner,id,hash,now(),rpc) : null)
          .catch(()=>null)};
        if (cache.size >= 32) cache.delete(cache.keys().next().value);
        cache.set(key,entry);
      }
      const value = await entry.promise;
      if (cache.get(key) === entry) {
        if (value) entry.until = value.until;
        else cache.delete(key);
      }
      return active() && value?.until > now() ? value : null;
    } catch { return null; }
  };
}

export function readingBrief(row,skills=[]) {
  const skill=skills.find(s=>typeof s==='string' && s.trim());
  const fit=row.role ? (skill ? 'Your profile and the posting both mention '+skill+'. Think of a time you used it to make a decision. What changed as a result?' : '') : row.fit;
  const sections = [
    ['What’s happening behind the scenes?',row.context],
    ['How this opportunity fits you',fit],
    ['How you could strategise for this role',row.strategy]
  ];
  const html = '<div class="z9-kicker">Z2.0ai · '+(row.role?'Role reading · Based on the posting':'Career reading')+' · Reviewed '+esc(row.day)+'</div>'+
    sections.filter(([,text])=>text).map(([title,text])=>
      '<p><strong>'+title+'</strong><br>'+esc(text)+'</p>').join('');
  return {html,ask:row.question};
}
