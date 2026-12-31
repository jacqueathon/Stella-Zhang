'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {collectBoard}=require('./full-boards.cjs');

const board=['Fixture','greenhouse','fixture'];
const opening={id:77,title:'Data Analyst ',location:{name:'Irvine, CA (Hybrid)'},
  absolute_url:'https://job-boards.greenhouse.io/fixture/jobs/77?gh_src=example',
  content:'&lt;p&gt;A full job description for this analyst position.&lt;/p&gt;'};
const uuid=n=>'01234567-89ab-cdef-0123-'+String(n).padStart(12,'0');
const feed=(...jobs)=>async()=>({jobs});

test('retains complete Greenhouse content, original fields and only approved regional links',async()=>{
  const jobs=await collectBoard(board,feed(opening,
    {...opening,id:78,active:false},{...opening,id:79,title:'General Application'},
    {...opening,id:80,location:{name:'Irvine, KY'}}));
  assert.deepEqual(jobs,[{provider:'greenhouse',external_id:'77',title:opening.title,
    location:opening.location.name,description:opening.content,employment_type:null,
    source_url:'https://job-boards.greenhouse.io/fixture/jobs/77'}]);
});

test('supports the verified Neros redirect and keeps other reviewed links unchanged',async()=>{
  const neros=['Neros Technologies','greenhouse','nerostechnologies'];
  const entry={...opening,absolute_url:'https://www.neros.tech/role?gh_jid=77'};
  const [result]=await collectBoard(neros,feed(entry));
  assert.equal(result.source_url,'https://job-boards.greenhouse.io/nerostechnologies/jobs/77');
  await assert.rejects(collectBoard(board,feed(entry)));
  await assert.rejects(collectBoard(neros,feed({...entry,id:78})));
  const legacy='https://boards.greenhouse.io/fixture/jobs/77';
  assert.equal((await collectBoard(board,feed({...opening,absolute_url:legacy})))[0].source_url,legacy);
});

test('rejects incomplete, duplicate or malformed data before returning a board',async()=>{
  await assert.rejects(collectBoard(board,async()=>({jobs:[opening],meta:{total:2}})));
  await assert.rejects(collectBoard(board,feed(opening,opening)));
  await assert.rejects(collectBoard(board,feed({...opening,content:opening.content+'\0'})));
  await assert.rejects(collectBoard(['Other','smartrecruiters','test'],async()=>[]));
});

test('checks deadlines including offsets and excludes unpublished jobs without ageing out open roles',async()=>{
  const listed={...opening,first_published:'2010-01-01T00:00:00Z',application_deadline:'2099-12-20T14:23:00-08:00'};
  assert.equal((await collectBoard(board,feed(listed))).length,1);
  for(const changes of [{application_deadline:'2011-01-01T00:00:00+02:00'},{first_published:'2098-01-01T00:00:00.000Z'}]){
    assert.deepEqual(await collectBoard(board,feed({...listed,...changes})),[]);
  }
  for(const application_deadline of ['invalid','2098-02-31T00:00:00Z','2098-12-31T11:59:00']){
    await assert.rejects(collectBoard(board,feed({...opening,application_deadline})));
  }
});

test('uses every Lever page exactly once and joins terms and salary to the right ID',async()=>{
  const rows=Array.from({length:101},(_,i)=>({
    id:uuid(i),text:'Product Analyst '+i,descriptionPlain:'Complete test duties for a product analyst.',
    hostedUrl:'https://jobs.lever.co/test.us/'+uuid(i),categories:{location:'Irvine, CA',commitment:'Full-time'},
    salaryRange:{currency:'USD',min:100,max:200,interval:'per-year-salary'},additionalPlain:'Details '+i
  }));
  const offsets=[];
  const result=await collectBoard(['Test','lever','test.us'],async url=>{
    const offset=Number(new URL(url).searchParams.get('skip'));
    offsets.push(offset);
    return rows.slice(offset,offset+100);
  });
  assert.deepEqual(offsets,[0,100]);
  assert.equal(result.length,101);
  assert.equal(result[100].external_id,uuid(100));
  assert.equal(result[100].employment_type,'Full-time');
  assert.match(result[100].description,/USD 100 – 200 per year\n\nDetails 100$/);
});

test('Ashby uses the official local address for eligibility and preserves the original role location',async()=>{
  const listed={id:uuid(1),title:'Research analyst',location:'Los Angeles - HQ',
    address:{postalAddress:{addressCountry:'US',addressRegion:'CA',addressLocality:'Carson'}},
    jobUrl:'https://jobs.ashbyhq.com/test/'+uuid(1),employmentType:'Intern',
    descriptionPlain:'Research analyst job description for this test.',compensation:{compensationTierSummary:'USD 20 per hour'}};
  const jobs=await collectBoard(['Fixture','ashby','test'],feed(listed,{...listed,id:uuid(2),isListed:false}));
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].location,listed.location);
  assert.equal(jobs[0].employment_type,'Intern');
  assert.equal(jobs[0].description,listed.descriptionPlain+'\n\nUSD 20 per hour');
});
