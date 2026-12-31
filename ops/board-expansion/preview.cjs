'use strict';
// Independent public preview. No database client, session, secrets or AI calls.
const {writeFileSync} = require('node:fs');
const {setTimeout:wait} = require('node:timers/promises');
const {createBoardRun} = require('../../collectors/hydrastack/board-reads.cjs');
const {boards,region,vacancy,requireValid,listings}=require('../../collectors/hydrastack/expansion.cjs');
const platforms=new Set(['greenhouse','lever','ashby']);
async function scan(board, read) {
  const [,provider,token]=board;
  requireValid(/^[\w-]+$/.test(token) && platforms.has(provider));
  const rows=[];
  if (provider==='lever') {
    for (;;) {
      const page=await read('https://api.lever.co/v0/postings/'+token+'?mode=json&limit=100&skip='+rows.length);
      requireValid(Array.isArray(page) && page.length<=100 && rows.length+page.length<=5000);
      rows.push(...page);
      if (page.length<100) break;
      await wait(500);
    }
  } else {
    const feed=await read(provider==='greenhouse' ?
      'https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs?content=true' :
      'https://api.ashbyhq.com/posting-api/job-board/'+token+'?includeCompensation=true');
    requireValid(Array.isArray(feed.jobs) && feed.jobs.length<=5000 && !feed.more && !feed.next &&
      feed.success!==false && (feed.meta?.total==null || feed.meta.total===feed.jobs.length));
    rows.push(...feed.jobs);
  }
  return {listed:rows.length, jobs:listings(board,rows)};
}
async function preview(readers=createBoardRun(), pause=wait) {
  const jobs=new Map(), counts=[];
  for (const board of boards) {
    const [employer,provider]=board;
    try {
      const result=await scan(board,readers.reader());
      counts.push({employer,listed:result.listed,regional:result.jobs.length});
      for (const job of result.jobs) jobs.set(job.url,job);
    } catch(error) {
      readers.failed({provider},'board',error);
      counts.push({employer,unavailable:true});
    }
    await pause(700);
  }
  const failed=readers.report('Expansion preview',boards.length);
  return {observed:new Date().toISOString(),failed,counts,jobs:[...jobs.values()]};
}
module.exports={region,vacancy,scan,preview};
if(require.main===module) {
  if(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_URL) throw Error('Use a clean environment for public previews');
  preview().then(result=>{
    writeFileSync('regional-preview.json',JSON.stringify(result));
    console.table(result.counts);
    console.log(result.jobs.length,'distinct regional listing URLs');
    if(result.failed) process.exitCode=1;
  }).catch(()=>{ console.error('Preview unavailable');process.exitCode=1; });
}
