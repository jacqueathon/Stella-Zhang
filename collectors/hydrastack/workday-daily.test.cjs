'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {targets,scan,initial,enqueue}=require('./workday-daily.cjs');
const sources=Array.from(targets,([board_token,employer_name])=>({board_token,employer_name,
  provider:'workday',enabled:false,validation_status:'source_pending',region_filter:'oc_la'}));
const page=(total,n,offset=0)=>({total,jobPostings:Array.from({length:n},(_,i)=>({
  externalPath:'/job/USA---California--Irvine/Analyst_'+(offset+i)
}))});
const post=(id,location='USA - California – Irvine')=>({jobPostingInfo:{
  jobReqId:id,title:'Analyst',location,jobDescription:'<p>SQL</p>'}});
const now=Date.parse('2026-12-19T12:00Z'), clock=()=>now, wait=async()=>{};
for (const s of sources) test(s.employer_name+' queues once, limits detail requests and resumes',async()=>{
  const delays=[];
  const a=await scan(s,null,async(url,body)=>body?page(5,5):post(url.split('_').pop()),
    async ms=>delays.push(ms),clock);
  assert.equal(a.requests,4);
  assert.deepEqual(delays,[30000,30000,30000]);
  assert.equal(a.jobs.length,3);
  const [tenant,shard,site]=s.board_token.split(':');
  assert.equal(a.jobs[0].source_url,'https://'+tenant+'.'+shard+'.myworkdayjobs.com/'+site+'/job/USA---California--Irvine/Analyst_0');
  assert.equal(a.jobs[0].description,'SQL');
  const b=await scan(s,a,async(url,body)=>body?page(5,5):post(url.split('_').pop()),wait,()=>now+86400000);
  assert.deepEqual(b.jobs.map(x=>x.requisition),['3','4']);
});
test('paused, unrelated and four-hour sources never make a request',async()=>{
  for(const changes of [{validation_status:'paused'},{board_token:'other:wd5:Test'},
    {enabled:true,validation_status:'verified'},{region_filter:'all'},{employer_name:'Other'}]) {
    assert.equal((await scan({...sources[0],...changes},null,async()=>assert.fail())).status,'skipped');
  }
});
test('preserves partial progress and honours Retry-After across runs',async()=>{
  let calls=0;
  const a=await scan(sources[1],null,async()=>{
    calls++;
    if(calls===1) return page(3,3);
    if(calls===2) return post('1','Irvine, CA, United States of America');
    throw Object.assign(Error(),{status:429,retryAt:now+3*86400000});
  },wait,clock);
  assert.equal(a.status,'http_429');
  assert.equal(calls,3);
  assert.equal(a.jobs.length,1);
  assert.equal(a.cursor.pending.length,2);
  assert.equal((await scan(sources[1],a,async()=>assert.fail(),wait,()=>now+2*86400000)).status,'cooldown');
});
test('Workday omitted totals, path validation and incomplete pages',()=>{
  const state=initial();
  enqueue(state,page(78,20),now);
  enqueue(state,page(0,0),now);
  enqueue(state,page(0,20,20),now);
  assert.equal(state.pages[0],40);
  assert.throws(()=>enqueue(state,{total:1,jobPostings:[{externalPath:'/job/../x'}]},now));
  state.hub=0;
  assert.throws(()=>enqueue(state,page(0,0),now));
});
test('closed, remote and out-of-region roles stay out of staging',async()=>{
  const a=await scan(sources[1],null,async(url,body)=>{
    if(body)return page(3,3);
    if(url.endsWith('_0'))return {jobPostingInfo:{...post('0').jobPostingInfo,canApply:false}};
    return post('1',url.endsWith('_1')?'Remote, CA':'Glendale, AZ');
  },wait,clock);
  assert.equal(a.status,'ok');
  assert.equal(a.jobs.length,0);
});

const {runBoards}=require('./workday-daily.cjs');
for(const [failure,expectedCode] of [[429,0],[503,0],[500,1],['write',1],['registry',1],['cooldown',0]]) {
  test('Ingram stages its job independently after Edwards '+failure,async()=>{
    const saved=[],calls=[],delays=[];
    const db={
      from(){
        return {
          select(){return this},
          eq(key,value){this[key]=value;return this},
          single(){
            const id=sources.findIndex(s=>s.board_token===this.board_token);
            if(!id && failure==='registry') return {error:true};
            return {data:{...sources[id],id}};
          },
          maybeSingle(){
            return {data:!this.source_id && failure==='cooldown'
              ? {next_attempt:new Date(now+86400000).toISOString()} : null};
          }
        };
      },
      rpc(fn,{p_source,p_token,p_result}){
        if(!p_source && failure==='write') return {error:true};
        saved.push([fn,p_source,p_token,p_result]);
        return {data:p_result.jobs.length};
      }
    };
    const read=async(url,body)=>{
      const tenant=new URL(url).hostname.split('.')[0];
      calls.push(tenant);
      if(tenant==='edwards') throw Object.assign(Error(),{status:failure==='write'?429:failure});
      return body?page(1,1):post('IM1');
    };
    const code=await runBoards(db,read,async ms=>delays.push(ms),clock);
    assert.equal(code,expectedCode);
    const skip=['registry','cooldown'].includes(failure);
    assert.deepEqual(calls,skip?['ingrammicro','ingrammicro']:['edwards','ingrammicro','ingrammicro']);
    assert.deepEqual(delays,skip?[30000]:[30000,30000]);
    assert.equal(saved.length,typeof failure==='number'?2:1);
    if(saved.length===2) {
      assert.equal(saved[0][1],0);
      assert.equal(saved[0][3].status,'http_'+failure);
      assert.equal(Date.parse(saved[0][3].next_attempt),now+86400000);
    }
    const [fn,id,token,result]=saved.at(-1);
    assert.deepEqual([fn,id,token],['record_daily_workday',1,sources[1].board_token]);
    assert.equal(result.status,'ok');
    assert.deepEqual(result.jobs.map(j=>j.requisition),['IM1']);
  });
}
