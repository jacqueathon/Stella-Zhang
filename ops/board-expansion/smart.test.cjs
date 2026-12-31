'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {scan}=require('./smart.cjs');
const board=['Demo','smartrecruiters','DemoUS'];
const base='https://api.smartrecruiters.com/v1/companies/DemoUS/postings';
const vacancy=id=>({company:{identifier:'DemoUS'},id,name:'Operations analyst',
  visibility:'PUBLIC',location:{country:'us',region:'CA',city:'Irvine'},
  ref:base+'/'+id,releasedDate:'2026-12-15T12:20:00Z'});
const now=Date.parse('2026-12-31T00:00:00Z');
const read=(board,pages)=>scan(board,async url=>{
  assert.equal(url,base+'?country=us&region=CA&limit=100&offset='+(pages[0].requestOffset??pages[0].offset));
  return pages.shift();
},label=>label==='Irvine, CA'?'Orange County':'',async()=>{},now);
test('SmartRecruiters reads only public regional listings released in the last 180 days',async()=>{
  const content=[vacancy('1'),{...vacancy('2'),visibility:'PRIVATE'},{...vacancy('3'),releasedDate:'2025-09-01'},
    {...vacancy('4'),releasedDate:'2027-01-01'},{...vacancy('5'),name:'General application'},
    {...vacancy('6'),location:{country:'us',city:'Irvine',region:'KY'}}];
  const x=await read(board,[{totalFound:6,offset:0,content:content.slice(0,3)},{totalFound:6,offset:3,content:content.slice(3)}]);
  assert.equal(x.listed,6);
  assert.deepEqual(x.jobs.map(j=>j.url),['https://jobs.smartrecruiters.com/DemoUS/1']);
});
test('SmartRecruiters rejects inconsistent pages, source IDs and third-party URLs',async()=>{
  const row=vacancy('1');
  for(const page of [{totalFound:1,requestOffset:0,offset:1,content:[row]},{totalFound:2,offset:0,content:[row,row]},
      {totalFound:1,offset:0,content:[{...row,ref:'https://example.org'}]},
      {totalFound:1,offset:0,content:[{...row,company:{identifier:'Other'}}]},
      {totalFound:2,offset:0,content:[]}]){
    await assert.rejects(read(board,[page]),/Unexpected SmartRecruiters/);
  }
});
