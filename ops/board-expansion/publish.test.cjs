'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {collect,readBoard}=require('./collect.cjs');
const {publisher,publish}=require('./publish.cjs');
const {prepare,batches}=require('./prepare.cjs');
const {records}=require('./enrol.cjs');
const config={SUPABASE_URL:'https://ifjnbaphheuhunpvyqvk.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_fixture'};
const board=['Fixture','greenhouse','example'];
const row={provider:'greenhouse',external_id:'123',title:'Data analyst',location:'Irvine, CA',
  source_url:'https://job-boards.greenhouse.io/example/jobs/123',employment_type:null,
  description:'&lt;p&gt;Work with datasets to develop marketing and operations reports.&lt;/p&gt;'};

test('registration is the approved roster, with no duplicate employer, source or career page',()=>{
  const rows=records();
  assert.equal(rows.length,286);
  assert.equal(rows.filter(r=>r.provider==='smartrecruiters').length,83);
  assert(rows.every(r=>r.career.endsWith('/'+r.token)));
});
test('plain job content preserves matching fields and a stable version hash',()=>{
  const item=prepare(board,row);
  assert.equal(item.description,'Work with datasets to develop marketing and operations reports.');
  assert.deepEqual(item.msba_tracks,['Data & AI']);
  assert.equal(item.description_hash,prepare(board,{...row,description:item.description}).description_hash);
  assert.notEqual(item.description_hash,prepare(board,{...row,title:'Analyst'}).description_hash);
  assert.throws(()=>prepare(board,{...row,description:'<script>bad()</script>'}));
  assert.throws(()=>prepare(board,{...row,provider:'lever'}));
});
test('only complete valid boards progress and a read error is isolated',async()=>{
  const roster=[['Fail','greenhouse','fail'],board,['Duplicate','greenhouse','duplicate']];
  const failures=[];
  const readers={reader:()=>()=>{},failed:(_,stage)=>failures.push(stage),report:()=>failures.length};
  const {results,failed}=await collect({roster,readers,wait:async()=>{},get:async ([name])=>{
    if(name==='Fail')throw Error('offline');
    return name==='Duplicate'?[row,row]:[row];
  }});
  assert.equal(failed,2);
  assert.equal(results.length,1);
  assert.equal(results[0].rows[0].source_url,row.source_url);
});
test('a restricted origin stops for this run without stopping another platform',async()=>{
  const roster=[board,board,['Test','lever','test']];
  const calls=[];
  const readers={reader:()=>()=>{},failed:()=>{},report:()=>2};
  await collect({roster,readers,wait:async()=>{},get:async b=>{
    calls.push(b[1]);
    if(b[1]==='greenhouse')throw Object.assign(Error(),{status:429});
    return [];
  }});
  assert.deepEqual(calls,['greenhouse','lever']);
});
test('SmartRecruiters preview cards by themselves cannot publish',async()=>{
  const b=['Example','smartrecruiters','Example'];
  const listing={id:'123',visibility:'PUBLIC',active:true,location:{city:'Irvine',country:'US',region:'CA'},
    company:{identifier:'Example'},releasedDate:new Date().toISOString(),name:'Analyst',
    ref:'https://api.smartrecruiters.com/v1/companies/Example/postings/123'};
  const read=async()=>({content:[listing],offset:0,totalFound:1});
  await assert.rejects(readBoard(b,read,async()=>{throw Error('missing detail');},async()=>{}));
});
test('only the pinned RPC receives credentials, without redirect or error body logging',async()=>{
  assert.throws(()=>publisher({...config,SUPABASE_URL:config.SUPABASE_URL+'.example.org'}));
  const send=publisher(config,async (url,options)=>{
    assert.equal(url.href,config.SUPABASE_URL+'/rest/v1/rpc/publish_regional_jobs');
    assert.equal(options.headers.apikey,config.SUPABASE_SECRET_KEY);
    assert.equal(options.headers.Authorization,undefined);
    assert.equal(options.redirect,'error');
    assert.equal(JSON.parse(options.body).items.length,1);
    return Response.json(1);
  });
  await send([row]);
  await assert.rejects(publisher(config,async()=>Response.json(0))([row]),/not confirmed/);
});
test('publish never replays an ambiguous batch or mixes board tokens',async()=>{
  const item=prepare(board,row);
  const group={token:'example',rows:[item]};
  let attempts=0;
  const result=await publish([group,{...group,token:'other'},group],async()=>{
    if(++attempts===1)throw Error('timeout');
  });
  assert.deepEqual(result,{complete:1,failures:2,saved:1});
  assert.equal(attempts,2);
  assert.deepEqual([...batches(Array(202).fill(item))].map(b=>b.length),[100,100,2]);
  assert.equal([...batches(Array(4).fill({description:'x'.repeat(200000)}))].length,2);
});
