'use strict';
// No credentials or extra requests. The preview owns pagination, regional
// eligibility, link validation and completeness checks for each public board.
const {scan}=require('./preview.cjs');
const descriptions=require('../../collectors/hydrastack/descriptions.cjs');
const {requireValid}=require('../../collectors/hydrastack/expansion.cjs');

function instant(value) {
  // A malformed timestamp must not silently extend an application deadline.
  requireValid(typeof value==='string' &&
    /^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value));
  const parsed=Date.parse(value);
  const date=value.slice(0,10);
  requireValid(Number.isFinite(parsed) && new Date(date).toISOString().slice(0,10)===date);
  return parsed;
}

function available(provider,row,now) {
  // A long-running public listing may still be open. Use the supplied deadline
  // and publication date, without inventing an expiry from the original age.
  if (row.application_deadline!=null && instant(row.application_deadline)<=now) return false;
  if (provider==='lever') {
    if (row.createdAt==null) return true;
    requireValid(Number.isSafeInteger(row.createdAt) && row.createdAt>0);
    return row.createdAt<=now;
  }
  const published=provider==='greenhouse'?row.first_published:row.publishedAt;
  return published==null || instant(published)<=now;
}

function complete(provider,token,job,row) {
  const lever=provider==='lever', ashby=provider==='ashby';
  // Match the original collector's strings, including location and whitespace.
  // Keep the complete Greenhouse content until the common conversion step.
  const title=lever?row.text:row.title;
  const location=lever?row.categories?.location:ashby?row.location:row.location?.name;
  const description=lever?descriptions.lever(row):ashby?descriptions.ashby(row):row.content;
  const employment_type=(lever?row.categories?.commitment:ashby?row.employmentType:null)||null;
  for (const field of [title,location,description]) {
    requireValid(typeof field==='string' && field.trim() && !field.includes('\0') && field.isWellFormed());
  }
  requireValid(employment_type===null || (typeof employment_type==='string' &&
    !employment_type.includes('\0') && employment_type.isWellFormed()));
  let source_url=job.url;
  // Greenhouse redirects this exact board path to the same Neros job ID.
  // The preview has already validated the employer, host and query string.
  if (provider==='greenhouse' && token==='nerostechnologies' &&
      source_url==='https://www.neros.tech/role?gh_jid='+job.id) {
    source_url='https://job-boards.greenhouse.io/nerostechnologies/jobs/'+job.id;
  }
  return {provider,external_id:job.id,title,location,source_url,description,employment_type};
}

async function collectBoard(board,read) {
  const [,provider,token]=board;
  requireValid(['greenhouse','lever','ashby'].includes(provider));
  const originals=new Map();
  const result=await scan(board,async url=>{
    const data=await read(url);
    const rows=provider==='lever'?data:data?.jobs;
    requireValid(Array.isArray(rows) && originals.size+rows.length<=5000);
    for (const row of rows) {
      requireValid(row?.id && !originals.has(String(row.id)));
      originals.set(String(row.id),row);
    }
    return data;
  });
  requireValid(result.listed===originals.size);
  const now=Date.now(),jobs=[];
  for (const entry of result.jobs) {
    const source=originals.get(entry.id);
    requireValid(source);
    if (available(provider,source,now)) jobs.push(complete(provider,token,entry,source));
  }
  return jobs;
}
module.exports={collectBoard};
