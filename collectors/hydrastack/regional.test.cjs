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
