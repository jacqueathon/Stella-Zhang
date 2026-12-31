'use strict';
// Fetch public content without any database credentials. The publish step has
// no board clients, and reads only these validated data files on this runner.
const fs=require('node:fs');
const {setTimeout:pause}=require('node:timers/promises');
const {createBoardRun}=require('../../collectors/hydrastack/board-reads.cjs');
const {plain}=require('../../collectors/hydrastack/descriptions.cjs');
const {boards,region,scan}=require('./preview.cjs');
const {collectBoard}=require('./full-boards.cjs');
const {fetchDetails}=require('./hydrate-smart.cjs');
const {prepare}=require('./prepare.cjs');

async function readBoard(board,read,details=fetchDetails,wait=pause) {
  if(board[1]!=='smartrecruiters')return collectBoard(board,read);
  const {jobs}=await scan(board,read);
  const rows=[];
  if(jobs.length)await wait(1000);
  for(const job of jobs)rows.push(await details(board,job,{plain,region}));
  return rows;
}

async function collect({roster=boards, readers=createBoardRun(), wait=pause, get=readBoard}={}) {
  const groups=Object.groupBy(roster,board=>board[1]);
  const results=[];
  await Promise.all(Object.values(groups).map(async group=>{
    let stop;
    for(const board of group) {
      const [,provider,token]=board;
      try {
        if(stop)throw stop;
        const jobs=await get(board,readers.reader());
        const rows=jobs.map(row=>prepare(board,row));
        if(new Set(rows.map(row=>row.source_url)).size!==rows.length)throw Error('Duplicate posting');
        results.push({token,rows});
      } catch(error) {
        readers.failed({provider},'board',error);
        if(error.stop || [401,403,429].includes(error.status))stop=error;
      }
      if(!stop)await wait(1100);
    }
  }));
  const failed=readers.report('Regional intake',roster.length);
  return {failed,results};
}
module.exports={collect,readBoard};
if(require.main===module) {
  if(process.env.SUPABASE_URL||process.env.SUPABASE_SECRET_KEY)throw Error('Credentials present during public read');
  collect().then(({results})=>{
    if(!results.length)throw Error('No complete boards');
    fs.writeFileSync(process.argv[2],JSON.stringify(results),{mode:0o600,flag:'wx'});
    console.log('Regional postings',results.reduce((n,b)=>n+b.rows.length,0));
  }).catch(()=>{console.error('::error::Regional reads unavailable');process.exitCode=1;});
}
