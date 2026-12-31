'use strict';
const {place} = require('./daily-discovery.cjs');
const boards = require('./expansion-boards.json');
const hosts = {greenhouse:'job-boards.greenhouse.io',lever:'jobs.lever.co',ashby:'jobs.ashbyhq.com'};
function requireValid(ok) { if (!ok) throw Error('Unexpected board response'); }
function region(location) {
  // Reuse the discovery county list with an explicit California state.
  for (let part of location.split(/;|\s+or\s+/i)) {
    part=part.trim().replace(/,\s*(?:United States(?: of America)?|USA)$/i,'');
    const city=place(part.replace(/([^,\s])\s+(CA|California)$/i,'$1, $2'));
    if (city) return city.region;
    if (/^(Los Angeles(?: - HQ| - Greater Area)?|Long Beach)$/i.test(part)) return 'Los Angeles County';
  }
  return '';
}
function vacancy([employer,provider,token], job) {
  if (job.isListed===false || job.active===false) return;
  const id=String(job.id), title=job.text||job.title;
  const location=job.categories?.location||job.location?.name||job.location;
  requireValid(typeof title==='string' && title.trim() && typeof location==='string');
  const county=region(location);
  if (!county || /\b(?:general application|join our talent community|expression of interest|talent pool|apply here|what's your passion|future opportunities)\b/i.test(title)) return;
  const url=new URL(job.absolute_url||job.hostedUrl||job.jobUrl);
  const description=job.content||job.descriptionPlain||job.descriptionHtml||job.description;
  requireValid(typeof description==='string' && description.trim().length>30 &&
    (provider==='greenhouse' ? /^\d+$/.test(id) : /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) &&
    url.origin==='https://'+hosts[provider] && !url.username && !url.password &&
    url.pathname==='/'+token+(provider==='greenhouse'?'/jobs/':'/')+id);
  return {employer,provider,id,title:title.trim(),location:location.trim(),county,url:url.origin+url.pathname};
}

function forSource(source) {
  if (source.region_filter !== 'oc_la') return;
  const board = boards.find(([,provider,token]) =>
    provider === source.provider && token === source.board_token);
  if (board) requireValid(source.company_website === board[3] && source.employer_name === board[0]);
  return board;
}
function listings(board,rows,cap=5000) {
  requireValid(rows.length<=cap && rows.every(x=>x?.id) &&
    new Set(rows.map(x=>String(x.id))).size===rows.length);
  return rows.map(x=>vacancy(board,x)).filter(Boolean);
}
// Only the reviewed boards opt into this extra check, once registered separately.
// Reuse the original adapters for full descriptions and keep the stored URL stable.
function validateExpansion(audit,rows) {
  if (!audit.expansion) return;
  requireValid(audit.complete);
  const result=listings(audit.expansion,rows,audit.cap);
  audit.eligible=new Map(result.map(item=>[item.id,item.url]));
}
module.exports={boards,region,vacancy,forSource,listings,validateExpansion,requireValid};
