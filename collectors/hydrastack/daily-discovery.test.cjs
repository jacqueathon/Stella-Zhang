const {test}=require('node:test');
const assert=require('node:assert/strict');
const {discover,save,place,board}=require('./daily-discovery.cjs');
const db={prospects:[],sources:[]};
const now=Date.UTC(2026,11,18);
const row={company_name:'Rivian',locations:['Irvine, CA'],active:true,is_visible:true,
  url:'https://jobs.lever.co/test/123',date_posted:now/1000};
const run=(records,data=db)=>discover(data,{test:records},now);
test('requires a recognised California location, visibility, recency and HTTPS',()=>{
  for(const loc of ['LA','Glendale, AZ','Long Beach, WA','Lake Forest, IL','Remote','San Jose, CA'])
    assert.equal(place(loc),undefined);
  assert.equal(place('Santa Monica, CA').region,'Los Angeles County');
  assert.equal(run([{...row,active:false},{...row,is_visible:false},{...row,date_posted:1},
    {...row,url:'javascript:alert(1)'},{...row,url:'https://user:pass@abc.com'}]).length,0);
});
test('prioritises UCI evidence and collapses repeats by name',()=>{
  const leads=run([{...row,company_name:'Example'},{...row,company_name:'PIMCO'},row,
    {...row,company_name:'Rivian, Inc.'}]);
  assert.deepEqual(leads.map(x=>x.priority),[1,2,3]);
  assert.equal(leads[0].uci_year,2024);
  assert.equal(leads[2].uci_url,null);
});
test('skips configured and excluded employers and recognises exact provider hosts',()=>{
  assert.equal(run([row],{...db,sources:[{provider:'lever',board_token:'TEST',employer_name:'Other'}]}).length,0);
  assert.equal(run([row],{...db,prospects:[{name:'Rivian',discovery_status:'excluded'}]}).length,0);
  assert.equal(board(new URL('https://jobs.lever.co.fake.com/test')),null);
  assert.equal(board(new URL('https://corp.wd5.myworkdayjobs.com/en-US/Careers/job/1')),'workday:corp:wd5:Careers');
});
test('two runs retain one candidate and one evidence row without touching active sources',async()=>{
  const tables={employer_prospects:new Map(),employer_discovery_leads:new Map()};
  const client={from(name){
    const table=tables[name];
    return {upsert(rows,{onConflict,ignoreDuplicates}){
      for(const r of rows){
        if(!ignoreDuplicates||!table.has(r[onConflict]))table.set(r[onConflict],{id:1,...r});
      }
      return {};
    },select(){return {in:()=>({data:[...table.values()]})}}};
  }};
  await save(client,run([row]));
  await save(client,run([row],{...db,prospects:[...tables.employer_prospects.values()]}));
  assert.equal(tables.employer_prospects.size,1);
  assert.equal(tables.employer_prospects.get('rivian').discovery_status,'candidate');
  assert.equal(tables.employer_discovery_leads.size,1);
  assert.equal(tables.employer_discovery_leads.get('rivian').prospect_id,1);
});
