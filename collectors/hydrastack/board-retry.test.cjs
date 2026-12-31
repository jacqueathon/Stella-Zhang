'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createBoardRun} = require('./board-reads.cjs');
const {spawnSync} = require('node:child_process');
const {mkdtempSync,readFileSync,rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');

const endpoint = 'https://api.lever.co/v0/postings/acme?skip=0';

if (process.env.BOARD_FIXTURE) {
  const expansion = process.env.BOARD_FIXTURE === 'expansion';
  const remote = process.env.BOARD_FIXTURE === 'remote';
  const counters = {reads:0, writes:0, snapshots:0};
  const timer = global.setTimeout;
  global.setTimeout = (fn,ms,...args) => timer(fn,ms===1200||ms===2000 ? 0 : ms,...args);
  const board = {provider:'greenhouse',board_token:'example',employer_name:'example',
    company_website:'https://example.org',region_filter:'oc_la',max_jobs:5000};
  if (expansion) {
    const [employer_name,provider,board_token,company_website]=require('./expansion-boards.json')
      .find(([,p,token])=>p==='greenhouse' && token==='harbingermotors');
    Object.assign(board,{employer_name,provider,board_token,company_website});
  }
  global.fetch = async (input,init={}) => {
    const url = new URL(input.url || input);
    const table = url.pathname.split('/').at(-1);
    if (url.hostname==='boards-api.greenhouse.io') {
      assert.equal(init.headers.apikey, undefined);
      assert.equal(init.method, undefined);
      if (url.pathname.includes('/blocked/')) return new Response('private detail',{status:403});
      if (++counters.reads===1) return new Response('gateway error',{status:502});
      if (expansion) {
        const entry={id:1,title:'Analyst',location:{name:'Garden Grove, CA'},
          content:'A sample regional job description for an analyst.',
          absolute_url:'https://job-boards.greenhouse.io/harbingermotors/jobs/1?ref=sample'};
        return Response.json({jobs:[entry,{...entry,id:2,title:"What's Your Passion"},
          {...entry,id:3,active:false},{...entry,id:4,location:{name:'Garden Grove, IA'}}]});
      }
      return Response.json({jobs:[{id:1,title:'Analyst',location:{name:'Irvine, CA (Remote US)'},
        content:'Business analysis',absolute_url:'https://job-boards.greenhouse.io/example/jobs/1'}]});
    }
    assert.equal(url.hostname,'example.supabase.co');
    const body=init.body && JSON.parse(init.body);
    if (table==='collector_sources') return Response.json([
      {...board,id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},
      {...board,id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',board_token:'blocked'}]);
    if (table==='hs_remote_save') {
      counters.writes++;
      assert.equal(body.items.length,1);
      return Response.json({ok:true});
    }
    if (table==='hs_remote_alerts') return Response.json([]);
    if (table==='companies') return Response.json([{id:1}]);
    if (table==='collector_runs') return Response.json({id:5});
    if (table==='jobs') {
      if (!body) return Response.json([]);
      if (expansion) {
        assert.equal(body.length,1);
        assert.equal(body[0].source_url,'https://job-boards.greenhouse.io/harbingermotors/jobs/1');
        assert.equal(body[0].location,'Garden Grove, CA');
      }
      counters.writes++;
      return Response.json(body.map(x=>({...x,id:7})));
    }
    if (table==='job_snapshots') counters.snapshots++;
    if (table==='job_snapshots'||table==='job_source_records') return new Response(null,{status:201});
    throw Error('unexpected call');
  };
  process.on('exit',()=>console.log('COUNTERS '+JSON.stringify(counters)));
  if (remote) {
    process.argv[1] = require.resolve('../remote/collect.mjs');
    import('../remote/collect.mjs');
  } else require('./collector-v5-local.cjs');
} else {
  function fixture(request) {
    let now=Date.parse('2026-12-30T14:00:00Z');
    const waits=[], urls=[];
    const run=createBoardRun({request:async (url,options)=>{
      assert.equal(options.redirect,'error');
      urls.push(url);
      return request(url,urls.length);
    },now:()=>now,pause:async ms=>{waits.push(ms);now+=ms;}});
    return {run,waits,urls};
  }

  test('retries only the failing public page and honours Retry-After', async()=>{
    const next=endpoint.replace('skip=0','skip=100');
    const {run,waits,urls}=fixture((url,n)=>{
      if (n===2) return new Response('',{status:503,headers:{'Retry-After':'Wed, 30 Dec 2026 14:00:06 GMT'}});
      if (n===3) throw Object.assign(Error('connection reset'),{cause:{code:'ECONNRESET'}});
      return Response.json({page:url});
    });
    const read=run.reader();
    await read(endpoint);
    assert.deepEqual(await read(next),{page:next});
    assert.deepEqual(urls,[endpoint,next,next,next]);
    assert.deepEqual(waits,[6000,4000]);
  });

  test('oversized backoff pauses only that host and never shortens Retry-After',async()=>{
    const {run,waits,urls}=fixture(url=>url===endpoint?
      new Response('',{status:503,headers:{'Retry-After':'150'}}):Response.json([]));
    await assert.rejects(run.reader()(endpoint),/HTTP 503/);
    await assert.rejects(run.reader()(endpoint+'x'),/cooling down/);
    await run.reader()('https://api.ashbyhq.com/posting-api/job-board/example');
    assert.equal(urls.length,2);
    assert.deepEqual(waits,[]);
  });

  test('restricted, invalid and non-board inputs are never retried',async()=>{
    for (const status of [400,401,403,404,429,200]) {
      const {run,waits,urls}=fixture(()=>new Response('unexpected',{status}));
      for (const url of [endpoint,'https://example.supabase.co/rest/v1/jobs',
          endpoint.replace('https:','http:'),endpoint.replace('api.lever.co','user@api.lever.co')]) {
        await assert.rejects(run.reader()(url));
      }
      assert.equal(urls.length,1);
      assert.deepEqual(waits,[]);
    }
  });

  test('transient failures stop at both per-board and per-run limits',async()=>{
    const {run,waits,urls}=fixture(()=>new Response('',{status:504}));
    for (let i=0;i<10;i++) await assert.rejects(run.reader()(endpoint+i),/HTTP 504/);
    assert.equal(urls.length,18);
    assert.deepEqual(waits,[2000,4000,2000,4000,2000,4000,2000,4000]);
  });

  test('full success and total failure differ, and database errors stay private',t=>{
    const messages=[];
    const summary=process.env.GITHUB_STEP_SUMMARY;
    delete process.env.GITHUB_STEP_SUMMARY;
    t.after(()=>{ if(summary!==undefined)process.env.GITHUB_STEP_SUMMARY=summary; });
    t.mock.method(console,'log',line=>messages.push(line));
    t.mock.method(console,'warn',line=>messages.push(line));
    const run=createBoardRun();
    assert.equal(run.report('Preview',1),0);
    run.failed({provider:'bad\nname',id:'leak'},'save',Error('private details'));
    assert.equal(run.report('Save',1),1);
    assert.match(messages[0],/collection success/);
    assert.match(messages[1],/collection failure/);
    assert.match(messages[2],/other unknown .database./);
    assert.doesNotMatch(messages.join(' '),/private details|bad|leak/);
  });

  for (const kind of ['regional','remote','expansion']) test(kind+' save path recovers one board, reports blocked board and writes once',()=>{
    const dir=mkdtempSync(join(tmpdir(),'board-summary-'));
    try {
      const summary=join(dir,'result');
      const result=spawnSync(process.execPath,[__filename,'--save'],{encoding:'utf8',timeout:15000,
        env:{SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'fake',HYDRA_AI_MODEL:'',
          BOARD_FIXTURE:kind,GITHUB_STEP_SUMMARY:summary}});
      assert.equal(result.status,1,result.stderr+result.stdout);
      assert.match(result.stdout,/partial success .*1\/2 boards completed .*extra GETs 1/);
      assert.match(result.stdout,new RegExp('COUNTERS '+JSON.stringify({reads:2,writes:1,snapshots:kind==='remote'?0:1})));
      const text=readFileSync(summary,'utf8');
      assert.match(text,/greenhouse bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb \(HTTP 403\)/);
      assert.doesNotMatch(text,/private detail|gateway error|fake/);
    } finally {rmSync(dir,{recursive:true,force:true});}
  });
}
