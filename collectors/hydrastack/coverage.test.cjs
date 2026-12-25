'use strict';
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const test = require('node:test');

if (process.env.GUARD_TEST_FIXTURE === 'local-simulation') {
  // Real collector entry point and database client, synthetic HTTP responses only.
  const seen = [];
  const fixture = process.env.FIXTURE;
  const boards = [
    ['greenhouse','empty'], ['greenhouse','partial'], ['greenhouse','missing'],
    ['ashby','remote'], ['lever','overseas'], ['greenhouse','duplicate']
  ];
  const job = {id:11, title:'Analyst', location:{name:'Dallas'}, absolute_url:'https://example.org/11'};
  const delay = global.setTimeout;
  global.setTimeout = (fn,ms,...args)=>delay(fn,ms===1200?0:ms,...args);
  global.fetch = async (input,init)=>{
    const url = new URL(input.url || input);
    if (url.pathname.endsWith('/collector_sources')) return Response.json(boards.map(([provider,token])=>({
      id:token, provider, board_token:token, employer_name:token, region_filter:'oc_la', max_jobs:5000
    })));
    if (url.hostname==='boards-api.greenhouse.io') {
      if (url.pathname.includes('/empty/')) return fixture==='bad' ? new Response('',{status:429}) : Response.json({jobs:[],meta:{total:0}});
      if (url.pathname.includes('/partial/')) return Response.json({jobs:[job],meta:{total:5}});
      if (url.pathname.includes('/duplicate/')) return Response.json({jobs:[job,job]});
      return Response.json({jobs:[{...job,location:null}]});
    }
    if (url.hostname==='api.ashbyhq.com') return Response.json({jobs:[{...job,location:'Remote',jobUrl:job.absolute_url}]});
    if (url.hostname==='api.lever.co') return Response.json([{id:5,text:'Analyst',categories:{location:'London'},hostedUrl:job.absolute_url}]);
    if (url.pathname.endsWith('/rpc/hs_guard_zero_selections')) {
      seen.push(JSON.parse(init.body).p_rows.map(x=>[x.id,x.listed]));
      return fixture==='rpcDown' ? new Response('',{status:403}) : Response.json(3);
    }
    seen.push('unexpected');
    throw Error('Unexpected write');
  };
  process.on('exit',()=>console.log('AUDIT '+JSON.stringify(seen)));
  require('./collector-v5-local.cjs');
} else {
  for(const fixture of ['preview','save','bad','rpcDown']) test('Regional coverage '+fixture,()=>{
    const result=spawnSync(process.execPath,[__filename,...(fixture==='preview'?[]:['--save'])],{
      encoding:'utf8',timeout:15000,
      env:{SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'mock',HYDRA_AI_MODEL:'',
        GUARD_TEST_FIXTURE:'local-simulation',FIXTURE:fixture}
    });
    assert.equal(result.status,fixture==='bad'?1:0,result.stderr+result.stdout);
    const rows=JSON.parse(result.stdout.split('\n').find(x=>x.startsWith('AUDIT ')).slice(6));
    const expected=[['remote',1],['overseas',1]];
    if(fixture!=='bad')expected.unshift(['empty',0]);
    assert.deepEqual(rows,fixture==='preview'?[]:[expected]);
    if(fixture==='rpcDown')assert.match(result.stderr,/Regional coverage incomplete/);
  });
}
