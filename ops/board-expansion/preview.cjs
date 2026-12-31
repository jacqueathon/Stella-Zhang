'use strict';
// Independent public preview. No database client, session, secrets or AI calls.
const {writeFileSync} = require('node:fs');
const {setTimeout:wait} = require('node:timers/promises');
const {createBoardRun} = require('../../collectors/hydrastack/board-reads.cjs');
const {boards:original,region,vacancy,requireValid}=require('../../collectors/hydrastack/expansion.cjs');
const {reviewPage,smartPage}=require('./review.cjs');
const {annotate}=require('./signals.cjs');
const boards=[...original,...require('./additional.json')];
const platforms=new Set(['greenhouse','lever','ashby']);
async function scan(board, read) {
  const [,provider,token]=board;
  if(provider==='smartrecruiters')return smartPage(board,read);
  requireValid(/^[\w-]+(?:\.[\w-]+)*$/.test(token) && platforms.has(provider));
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
  return {listed:rows.length, jobs:reviewPage(board,rows)};
}
async function preview(readers=createBoardRun(), pause=wait, roster=boards) {
  const jobs=new Map(), counts=[];
  // Different API origins may progress independently. One request stream per origin.
  const groups=new Map();
  for(const board of roster){
    if(!groups.has(board[1]))groups.set(board[1],[]);
    groups.get(board[1]).push(board);
  }
  await Promise.all([...groups.values()].map(async group=>{
    for (const board of group) {
      const [employer,provider]=board;
      try {
        const result=await scan(board,readers.reader());
        counts.push({employer,listed:result.listed,regional:result.jobs.length});
        for (const job of result.jobs) jobs.set(job.url,job);
      } catch(error) {
        readers.failed({provider},'board',error);
        counts.push({employer,unavailable:true});
      }
      await pause(1100);
    }
  }));
  counts.sort((a,b)=>a.employer.localeCompare(b.employer));
  const failed=readers.report('Expansion preview',roster.length);
  return {observed:new Date().toISOString(),failed,counts,jobs:[...jobs.values()].map(annotate)};
}
module.exports={boards,region,vacancy,scan,preview};
if(require.main===module) {
  if(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_URL) throw Error('Use a clean environment for public previews');
  preview().then(result=>{
    writeFileSync('regional-preview.json',JSON.stringify(result));
    console.table(result.counts.filter(c=>c.unavailable || c.regional===0));
    console.log(result.counts.filter(c=>c.regional>0).length,'employers with regional links');
    console.log(result.jobs.length,'distinct regional listing URLs');
    if(result.failed) process.exitCode=1;
  }).catch(()=>{ console.error('Preview unavailable');process.exitCode=1; });
}
