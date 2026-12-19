const test=require('node:test'),assert=require('node:assert/strict');
const r=require('./regional.cjs');
test('DOL release sort, regional shortlist and fair overlap',()=>{
  const prefix='https://www.dol.gov/media/LCA_Disclosure_Data_FY';
  const info=r.latest(prefix+'2026_Q4.xlsx '+prefix+'2027_Q1.xlsx');
  assert.equal(info.period,'FY2027_Q1');
  assert.throws(()=>r.latest('https://example.org/a.xlsx'));
  const rows=r.lca([['Test LLC','ORANGE',12],['AbbVie','ORANGE',2],['Other Inc','KERN',9]],info);
  assert.equal(rows.length,2);
  assert.equal(rows[0].certified_lcas,2);
  assert.ok(r.uci().length>=130);
});
test('public directory filters exclude owner details and future dates',()=>{
  const sample={city:'LOS ANGELES',naics:'541000',business_name:'Firm Inc',location_start_date:'2025-01-01'};
  assert.equal(r.losAngeles([sample,sample,{...sample,business_name:'Person'},{...sample,business_name:'Other LLC',location_start_date:'2099-01-01'}]).length,1);
  const line='Firm LLC'.padEnd(36)+'Street'.padEnd(27)+'Owner'.padEnd(36)+'A123456 01/01/2020';
  const [row]=r.huntington('Active Business Licenses Report\n'+line);
  assert.equal(row.employer_name,'Firm LLC');
  assert.doesNotMatch(JSON.stringify(row),/Owner|Street/);
});
test('Indeed fail closed and use local cards only',()=>{
  const url='https://www.indeed.com/jobs?q=analyst';
  assert.equal(r.allowed('',url),false);
  assert.equal(r.allowed('User-agent: *\nDisallow: /jobs',url),false);
  assert.equal(r.allowed('User-agent: *\nAllow: /',url),true);
  const html='<div class="job_seen_beacon"><a data-jk="1234567890abcdef">Analyst</a><b data-testid="company-name">Firm</b><b data-testid="text-location">Irvine, CA 92612</b></div>';
  assert.equal(r.indeed(html+html).length,1);
  assert.equal(r.indeed(html.replace('Irvine','Oakland')).length,0);
});
test('index references require exact host, location and ID',()=>{
  const a={title:'Firm hiring Analyst in Los Angeles, CA | LinkedIn',url:'https://www.linkedin.com/jobs/view/analyst-1234567890?trk=unused'};
  const rows=r.linkedin([a,a,{...a,url:a.url.replace('.com','.com.fake')},{...a,title:'No city'}]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].posting_url,'https://www.linkedin.com/jobs/view/1234567890');
});
test('only official new fair PDFs are flagged for review',()=>{
  const href='/wp-content/uploads/2027/01/Winter-Career-Fair.pdf';
  assert.deepEqual(r.fairUpdates('<a href="'+href+'">a</a><a href="https://example.org'+href+'">b</a>'),
    ['https://career.uci.edu'+href]);
});

const {download,tracker,SourceError}=require('./regional-health.cjs');
const mockUrl='https://example.org/release';
const failure=status=>Object.assign(new Error('private details'),{status:22,stdout:'\n'+status});
test('transient HTTP and timeout retries return only the successful response',async()=>{
  let calls=0;
  const waits=[];
  const result=await download(()=>{
    calls++;
    if(calls===1)throw failure(503);
    if(calls===2)throw Object.assign(new Error(),{status:28,stdout:'partial\n200'});
    return 'records\n200';
  },mockUrl,null,'Test',n=>waits.push(n));
  assert.equal(result,'records');
  assert.deepEqual(waits,[2000,4000]);
});
test('permanent denials, redirects and persistent outages have bounded safe errors',async()=>{
  for(const [status,max] of [[403,1],[302,1],[503,3]]){
    let calls=0;
    await assert.rejects(download(()=>{
      calls++;
      if(status===302)return 'redirect\n302';
      throw failure(status);
    },mockUrl,null,'Test',()=>{}),new RegExp('HTTP '+status+' after '+max));
    assert.equal(calls,max);
  }
});
test('DOL outage allows a partial refresh without deleting or replacing stored DOL data',async()=>{
  const logs=[],writes=[];
  const t=tracker({from:()=>({upsert:async rows=>{writes.push(rows);return {};}})},(...args)=>logs.push(args.join(' ')));
  await t.source('LA City',()=>[{source:'la_city'}]);
  await t.source('DOL',()=>{throw new SourceError('HTTP 503');});
  assert.ok(t.finish());
  assert.deepEqual(writes,[[{source:'la_city'}]]);
  assert.match(logs.join(' '),/::warning::DOL.*HTTP 503.*PARTIAL/);
});
test('static rosters alone cannot conceal an outage of all live employer feeds',async()=>{
  const t=tracker(null,()=>{});
  await t.source('UCI fairs',r.uci,'static');
  await t.source('Indeed',()=>[{}],'optional');
  await t.source('DOL',()=>[]);
  assert.equal(t.finish(),false);
});
test('database errors always fail and are redacted even with an up-to-date DOL release',async()=>{
  for(const action of ['read','write']){
    const logs=[];
    const t=tracker({from:()=>({upsert:async()=>({error:{message:'private'}})})},(...args)=>logs.push(args.join(' ')));
    await t.source('DOL',()=>null);
    await t.source('City',()=>{if(action==='read')throw new Error('private');return [{}];});
    assert.equal(t.finish(),false);
    assert.doesNotMatch(logs.join(' '),/private|No live/);
  }
});

const h1b=require('./regional-h1b.cjs');
const header='Line by line,Fiscal Year,Employer (Petitioner) Name,Tax ID,Industry (NAICS) Code,Petitioner City,Petitioner State,Petitioner Zip Code,New Employment Approval,New Employment Denial,Continuation Approval,Continuation Denial,Change with Same Employer Approval,Change with Same Employer Denial,New Concurrent Approval,New Concurrent Denial,Change of Employer Approval,Change of Employer Denial,Amended Approval,Amended Denial';
const petitioner='1,2026,"Example, Inc",1234,51,IRVINE,CA,92617,2,1,3,0,0,0,0,1,4,0,1,0';
test('regional H-1B counts exclude nonlocal rows and omit identifiers',()=>{
  const csv=[header,petitioner,petitioner.replace('1234','4321'),petitioner.replace('CA','TX'),petitioner.replace('IRVINE','OAKLAND')].join('\n');
  assert.deepEqual(h1b.aggregate(csv,2026),{source_rows:4,entries:[['Example, Inc','example','Irvine','Orange County',4,6,8,20,4]]});
  assert.throws(()=>h1b.aggregate(csv,2025));
  assert.throws(()=>h1b.aggregate(csv.replace('Denial','Other'),2026));
  assert.throws(()=>h1b.aggregate(csv.replace(',2,1,',',bad,1,'),2026));
});
test('mirror skips current releases and retains previous history on truncated response',async()=>{
  const sha='a'.repeat(40),warnings=[];
  let requests=0;
  const db={from(){return this},select(){return this},eq(k,y){this.year=y;return this},order(){return this},
    limit(){return {data:[{revision:this.year===2026?'old':sha}]}},upsert(){assert.fail()}};
  await h1b.sync(db,async()=>++requests===1?JSON.stringify({sha}):header+'\n'+petitioner,n=>warnings.push(n));
  assert.equal(requests,2);
  assert.deepEqual(warnings,['H-1B FY2026']);
  db.limit=()=>({error:true});
  await assert.rejects(h1b.sync(db,async()=>JSON.stringify({sha}),()=>{}),/database read/);
});
