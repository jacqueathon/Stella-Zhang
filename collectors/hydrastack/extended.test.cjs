'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const collect = require('./extended.cjs');
const local = s => /Irvine|Glendale/.test(s);
const sr = {provider:'smartrecruiters', board_token:'Example'};
const wd = {provider:'workday', board_token:'test:wd5:Careers'};
const location = {city:'Irvine',country:'us',region:'CA'};
const detail = {name:'Analyst',id:'123',company:{identifier:'Example'},location,
  active:true,visibility:'PUBLIC',postingUrl:'https://jobs.smartrecruiters.com/Example/123-analyst',
  jobAd:{sections:{jobDescription:{text:'<p>Analyse data</p>'},qualifications:{text:'SQL'}}},
  compensation:{min:20,max:25,currency:'USD',period:'Hourly'}};
test('SmartRecruiters paginates, checks state, preserves qualifications and salary',async()=>{
  const calls=[];
  const result=await collect(sr,local,async url=>{
    calls.push(url);
    if(url.includes('offset=0'))return {totalFound:2,content:[{id:'1',location:{...location,city:'Glendale',region:'AZ'}}]};
    if(url.includes('offset=1'))return {totalFound:2,content:[detail]};
    return detail;
  });
  assert.equal(calls.length,3);
  assert.equal(result.length,1);
  assert.match(result[0].description,/Analyse data[\s\S]*SQL[\s\S]*USD 20 - 25 Hourly/);
});
test('rejects other employer links and missing descriptions',async()=>{
  for(const change of [{postingUrl:'https://jobs.smartrecruiters.com/Other/123-x'},{jobAd:{}}]){
    await assert.rejects(collect(sr,local,async url=>url.includes('?')?
      {totalFound:1,content:[detail]}:{...detail,...change}));
  }
});
test('Workday checks additional locations and deduplicates search results',async()=>{
  let fetched=0;
  const jobs=await collect(wd,local,async (url,body)=>{
    if(body)return {total:1,jobPostings:[{externalPath:'/job/US/Analyst_12'}]};
    fetched++;
    return {jobPostingInfo:{jobReqId:'12',title:'Analyst',location:'Glendale, AZ',
      additionalLocations:['USA-CA Irvine'],jobDescription:'<p>SQL</p>'}};
  });
  assert.equal(fetched,1);
  assert.equal(jobs[0].location,'USA-CA Irvine');
  assert.equal(jobs[0].source_url,'https://test.wd5.myworkdayjobs.com/Careers/job/US/Analyst_12');
});
test('fails closed on invalid tenant, paths, interrupted pages and throttling',async()=>{
  await assert.rejects(collect({...wd,board_token:'other.example:wd1:x'},local),/site/);
  await assert.rejects(collect(wd,local,async()=>({total:1,jobPostings:[{externalPath:'/job/../bad'}]})),/path/);
  await assert.rejects(collect(sr,local,async()=>({totalFound:1,content:[]})),/pagination/);
  await assert.rejects(collect(wd,local,async()=>{throw Error('HTTP 429')}),/429/);
});
test('Workday retains the initial total when subsequent pages report zero',async()=>{
  const offsets=[];
  const jobs=await collect(wd,local,async (url,body)=>{
    if(body){
      if(body.searchText!=='Irvine') return {total:0,jobPostings:[]};
      offsets.push(body.offset);
      return {total:body.offset===0?3:0,jobPostings:[{externalPath:'/job/US/Analyst_'+body.offset}]};
    }
    return {jobPostingInfo:{jobReqId:url.split('_').pop(),title:'Analyst',location:'Irvine, CA',jobDescription:'SQL'}};
  });
  assert.deepEqual(offsets,[0,1,2]);
  assert.equal(jobs.length,3);
});
test('Workday does not accept an interrupted second page',async()=>{
  await assert.rejects(collect(wd,local,async (_,body)=>body.offset===0?
    {total:2,jobPostings:[{externalPath:'/job/US/Analyst_1'}]}:{total:0,jobPostings:[]}),/pagination/);
});
