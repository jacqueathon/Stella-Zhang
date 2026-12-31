// The optional #222 table is separate from the workspace. Only a live search
// requests these columns. Never pass the full row to the profile or job cards.
export function careerHistoryReader(client, owner, current) {
  return async signal => {
    if (!owner || !current() || signal?.aborted) return null;
    try {
      const timeout = AbortSignal.timeout(2500);
      const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const {data, error} = await client.from('customer_insights')
        .select('top_industry,industry_history,recent_titles')
        .eq('owner_id', owner).abortSignal(stop).maybeSingle();
      return error || stop.aborted || !current() ? null : data;
    } catch {
      // A missing migration, timeout or unavailable account must not block search.
      return null;
    }
  };
}

const generic = new Set(('the and for with lead staff senior junior principal specialist analyst associate ' +
  'manager director assistant engineer data intern internship trainee coordinator executive head officer ' +
  'general services professional experienced').split(' '));
const clean = (s, max) => typeof s === 'string' && s.length <= max && !/@|https?:|www\.|\d{5}/i.test(s) ? s : '';
const tokens = s => s.toLowerCase().match(/[a-z]{3,}/g) || [];
const meaningful = s => [...new Set(tokens(s).filter(t => !generic.has(t)))];
// Ignore generic fragments of multi-word industry labels, e.g. "life" or "real".
const industryTerms = name => name.toLowerCase().split(/\s+(?:&|and)\s+/)
  .map(t => tokens(t).join(' '))
  .filter(t => t.length >= 3 && !['consumer','services','food service'].includes(t));

// Employment duration never changes a match. Use only role and industry evidence.
export function historyBonus(row, model, encode) {
  if (!row) return null;
  const titles = Array.isArray(row.recent_titles) ? row.recent_titles.slice(0,5).map(s => clean(s,70)) : [];
  const prior = meaningful(titles.join(' '));
  const sectors = new Map();
  const top = clean(row.top_industry,60);
  if (top) sectors.set(top,'');
  // Use Mike's structured relevance label, never parse the free-text "why".
  if (Array.isArray(row.industry_history)) {
    for (const entry of row.industry_history.slice(0,12)) {
      const name = clean(entry?.industry,60);
      if (name && ['direct','transferable','limited'].includes(entry.relevance)) sectors.set(name,entry.relevance);
    }
  }
  if (!prior.length && !sectors.size) return null;
  const industries = [...sectors].map(([name,level]) => ({terms:industryTerms(name),level,primary:name===top}));
  let vector;
  return job => {
    const title = new Set(tokens(job.title));
    const role = prior.some(t => title.has(t));
    const text = ' '+tokens(job.title+' '+job.excerpt).join(' ')+' ';
    let industry = 0;
    for (const {terms,level,primary} of industries) {
      if (!terms.some(term => text.includes(' '+term+' '))) continue;
      const relevance = level==='transferable' ? 0.55 : level==='direct' ? 0.65 : 0;
      industry = Math.max(industry,(primary ? 1 : 0.5) + relevance);
    }
    // A past industry can differ from the new one. Only carry the transferable
    // label across sectors when a specific past responsibility also matches.
    if (!industry && role && industries.some(item => item.level==='transferable')) industry = 0.35;
    // Use the same normalized 10,000-scale projection as Brian's job vectors.
    // Require concrete overlap before adding semantic similarity. No deductions.
    if (!role && !industry) return 0;
    vector ??= encode(model, prior.join(' ')+' '+top);
    const similarity = vector.reduce((sum,x,i)=>sum+x*(job.v[i]||0),0)/1e8;
    return Math.min(3.25,(role ? 1.25 : 0) + industry + 0.4*Math.max(0,similarity));
  };
}
