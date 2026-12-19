'use strict';
const {plain} = require('./descriptions.cjs');
const {setTimeout: wait} = require('node:timers/promises');

function check(ok, message) {
  if (!ok) throw Error(message);
}

async function request(url, body) {
  await wait(new URL(url).hostname.endsWith('.myworkdayjobs.com') ? 12000 : 1200);
  const response = await fetch(url, {
    redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: {Accept: 'application/json', ...(body && {'Content-Type':'application/json'})},
    ...(body && {method:'POST', body:JSON.stringify(body)})
  });
  check(response.ok, 'Board HTTP ' + response.status + '. Stopping this source.');
  return response.json();
}

async function pages(read, key, totalKey, limit, cap) {
  const rows = [];
  let expected;
  for (;;) {
    const data = await read(rows.length);
    const total = data[totalKey], page = data[key];
    check(Number.isSafeInteger(total) && total >= 0 && Array.isArray(page) &&
      page.length <= limit && total <= cap && rows.length + page.length <= cap,
      'Unexpected or oversized board response');
    // Workday can report total=0 after offset zero. Keep the first page's target.
    if (expected === undefined || key !== 'jobPostings') expected = total;
    rows.push(...page);
    if (rows.length >= expected) return rows;
    check(page.length, 'Incomplete pagination');
  }
}

function smartLocation(loc, local) {
  if (!loc || loc.country?.toLowerCase() !== 'us' ||
      !/^(CA|California)$/i.test(loc.region) || !local(loc.city)) return '';
  return loc.city + ', CA';
}

async function smart(token, cap, local, read) {
  check(/^[A-Za-z0-9_-]+$/.test(token), 'Invalid SmartRecruiters company');
  const base = 'https://api.smartrecruiters.com/v1/companies/' + token + '/postings';
  const list = await pages(offset => read(base+'?country=us&limit=100&offset='+offset),
    'content','totalFound',100,cap);
  const results = [];
  const seen = new Set();
  for (const row of list) {
    if (!smartLocation(row.location,local) || seen.has(row.id)) continue;
    check(/^\d+$/.test(row.id), 'Invalid posting ID');
    seen.add(row.id);
    const d = await read(base+'/'+row.id);
    if (d.active === false || d.visibility !== 'PUBLIC') continue;
    const location = smartLocation(d.location,local);
    if (!location) continue;
    const url = new URL(d.postingUrl);
    check(d.company?.identifier === token && String(d.id) === String(row.id) &&
      url.origin === 'https://jobs.smartrecruiters.com' && !url.username && !url.password &&
      url.pathname.split('/')[1] === token &&
      /^\/[\w-]+\/\d+(-[^/]+)?$/.test(url.pathname) &&
      url.pathname.split('/')[2].split('-')[0] === String(row.id), 'Posting identity mismatch');
    const sections = d.jobAd?.sections;
    check(plain(sections?.jobDescription?.text), 'Missing SmartRecruiters description');
    const text = Object.values(sections).flatMap(s=>[plain(s?.title),plain(s?.text)]);
    const pay = d.compensation;
    if (pay && [pay.min,pay.max].every(Number.isFinite))
      text.push([pay.currency,pay.min,'-',pay.max,pay.period].filter(v=>v!=null).join(' '));
    results.push({provider:'smartrecruiters', external_id:String(d.id), title:d.name, location,
      source_url:url.origin+url.pathname, employment_type:d.typeOfEmployment?.label || null,
      description:text.filter(Boolean).join('\n\n')});
  }
  return results;
}

async function workday(token, cap, local, read) {
  check(/^[a-z0-9-]+:wd\d+:[\w-]+$/.test(token), 'Invalid Workday site');
  const [tenant, shard, site] = token.split(':');
  const host = 'https://'+tenant+'.'+shard+'.myworkdayjobs.com';
  const base = host+'/wday/cxs/'+tenant+'/'+site;
  const paths = new Set(), results = [];
  // Search local hubs. Check actual locations even for multi-site postings.
  for (const searchText of ['Irvine','Los Angeles']) {
    const rows = await pages(offset=>read(base+'/jobs',
      {appliedFacets:{},limit:20,offset,searchText}), 'jobPostings','total',20,cap);
    for (const row of rows) paths.add(row.externalPath);
  }
  check(paths.size <= cap,'Too many Workday postings');
  for (const path of paths) {
    check(/^\/job\/[^?#\s\\]+$/.test(path) && new URL(base+path).href === base+path,
      'Invalid Workday path');
    const d = (await read(base+path)).jobPostingInfo;
    check(d && d.jobReqId && d.title, 'Missing Workday posting');
    if (d.canApply === false || d.posted === false) continue;
    const places = [d.location,...(d.additionalLocations || [])].filter(x=>
      typeof x==='string' && /\b(CA|California)\b/i.test(x) && local(x));
    if (!places.length) continue;
    const description = plain(d.jobDescription);
    check(description, 'Missing Workday description');
    results.push({provider:'workday', external_id:String(d.jobReqId), title:d.title,
      location:[...new Set(places)].join('; '), description, employment_type:d.timeType || null,
      source_url:host+'/'+site+path});
  }
  return results;
}

module.exports = (source, local, read=request) => {
  const adapter = source.provider === 'workday' ? workday : smart;
  return adapter(source.board_token,source.max_jobs || 5000,local,read);
};
