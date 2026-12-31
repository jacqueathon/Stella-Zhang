import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {searchBoards,recommend,researchPanel} from '../dist/career-research.mjs';
import {careerHistoryReader,historyBonus} from '../dist/career-history.mjs';

const model=JSON.parse(readFileSync(new URL('../dist/career-model.json',import.meta.url)));
const profile={id:'account-one',focus:'Data & analytics',roles:'Data Analyst',goal:'Analyze business performance',
  skills:['SQL','Excel','Tableau'],location:'Irvine, CA',mode:'Hybrid',opportunity:'Full-time'};
const bank={years_experience:3,top_industry:'Finance & banking',recent_titles:['Credit Risk Analyst'],
  industry_history:[{industry:'Finance & banking',months:36,jobs:1,relevance:'transferable',why:'Do not use this private note'}]};
const listings=[
  ['discord','Product Data Analyst','Use SQL, Excel and Tableau to analyze product usage and trial conversions.',1],
  ['figma','Operations Data Analyst','Use SQL, Excel and Tableau to measure delivery times and plan routes.',2],
  ['rocketlab','Marketing Data Analyst','Use SQL, Excel and Tableau to compare campaign costs and new subscriptions.',1],
  ['reddit','Credit Risk Data Analyst','Use SQL and Tableau for banking risk analysis. Track late payments and defaults.',3],
  ['thetradedesk','Inventory Data Analyst','Use SQL and Excel for retail analysis. Forecast store inventory.',2],
  ['robinhood','Clinical Data Analyst','Use SQL and Tableau for healthcare reporting. Analyze delays and wait times.',1]
];

function mockBoards(rows=listings) {
  const calls=[];
  const get=async (url,options)=>{
    const {pathname,search}=new URL(url);
    assert.equal(search,'');
    assert.equal(options.credentials,'omit');
    assert.equal(options.body,undefined);
    calls.push(url);
    const [,,,board,,id]=pathname.split('/');
    const jobs=rows.map(([name,title,desc,years],i)=>({name,title,id:i+1,location:{name:'Irvine, CA'},
      absolute_url:'https://job-boards.greenhouse.io/'+name+'/jobs/'+(i+1),
      content:'Full-time. Hybrid. '+desc+(years?' Minimum '+years+' years of professional experience.':'')}))
      .filter(j=>j.name===board);
    return {ok:true,json:async()=>id?jobs.find(j=>j.id===Number(id)):{jobs:jobs.map(({content,...j})=>j)}};
  };
  return {calls,get};
}
const ranked=(index,p=profile)=>recommend(index,p).map(({job,score,reasons,cautions})=>({title:job.title,score,reasons,cautions}));
const search=(history,boards=mockBoards(),p=profile)=>searchBoards(model,p,boards.get,undefined,history);

test('career history changes close matches without changing the shortlist, profile or serialized jobs',async()=>{
  const a=mockBoards(),b=mockBoards(),original=structuredClone(profile);
  const before=await search(null,a),after=await search(bank,b);
  assert.equal(ranked(before)[0].title,'Product Data Analyst');
  assert.equal(ranked(after)[0].title,'Credit Risk Data Analyst');
  assert.deepEqual(b.calls,a.calls);
  assert.equal(b.calls.length,16);
  assert.deepEqual(profile,original);
  assert.deepEqual(ranked(after,{...profile,id:'account-two'}),ranked(before));
  assert.deepEqual(ranked(structuredClone(after)),ranked(before));
  for(const result of [JSON.stringify(after),JSON.stringify(recommend(after,profile)),researchPanel(after,profile)]) {
    assert.doesNotMatch(result,/Do not use this private note|Finance & banking|recent_titles|years_experience/);
  }
  const samples=[
    ['Inventory Analyst','Consumer & retail',2,'Inventory Data Analyst'],
    ['Clinical Reporting Analyst','Healthcare & life sciences',1,'Clinical Data Analyst']
  ];
  for(const [title,industry,years,expected] of samples){
    const history={recent_titles:[title],top_industry:industry,industry_history:[{industry,relevance:'transferable'}],years_experience:years};
    assert.equal(ranked(await search(history))[0].title,expected);
  }
});

test('missing, questionnaire-only and malformed history retain exact scores, order and reasons',async()=>{
  const baseline=ranked(await search());
  for(const row of [null,{}, {personality_type:'The Analyst',phone:'5551234567',current_location:'Irvine'},
      {years_experience:999,top_industry:[],recent_titles:[{},123,'a@example.test'],industry_history:[null,42]},
      {years_experience:null,recent_titles:['Analyst'],industry_history:{},top_industry:''}]) {
    assert.deepEqual(ranked(await search(row)),baseline);
  }
});

test('title, industry and transferable experience count but years never change the score',async()=>{
  const score=async history=>ranked(await search(history)).find(x=>x.title==='Credit Risk Data Analyst').score;
  const base=await score();
  const noTransfer={...bank,industry_history:[]};
  assert.ok(await score({recent_titles:bank.recent_titles})>base);
  assert.ok(await score({top_industry:bank.top_industry})>base);
  assert.ok(await score(bank)>await score(noTransfer));
  assert.equal(await score({years_experience:3}),base);
  assert.deepEqual(ranked(await search({...bank,years_experience:0})),ranked(await search(bank)));
  assert.ok(await score(bank)<=base+3.25);
  assert.equal(await score({...bank,industry_history:[{...bank.industry_history[0],why:'different text'}]}),await score(bank));
});

test('history cannot override seniority or stage, or be mistaken for specialist years',async()=>{
  const d=mockBoards([
    ['discord','Senior Credit Risk Data Analyst','Banking. Use SQL and Tableau.',3],
    ['figma','Credit Risk Data Analyst Intern','Internship. Banking. Use SQL and Tableau.',2],
    ['reddit','Credit Risk Data Analyst','Minimum 2 years of experience with Rust. Banking. Use SQL and Tableau.',0]
  ]);
  const p={...profile,graduation:'2027-06'};
  const base=ranked(await search(null,d,p),p);
  const withHistory=ranked(await search(bank,d,p),p);
  assert.equal(base.length,3);
  for(const row of base.filter(t=>/Senior|Intern/.test(t.title)))assert.deepEqual(withHistory.find(t=>t.title===row.title),row);
  assert.deepEqual(ranked(await search({years_experience:6},d,p),p),base);
});

test('transferable roles can cross industries without rewarding general or specialist years',async()=>{
  const jobs=mockBoards([
    ['discord','Credit Risk Data Analyst','Use SQL and Tableau to model risk for a technology platform.',0],
    ['figma','Operations Data Analyst','Use SQL. 3+ years of professional experience required.',0],
    ['reddit','Product Data Analyst','Use SQL. 3+ years of experience in product analytics.',0]
  ]);
  const scores=async row=>Object.fromEntries(ranked(await search(row,jobs)).map(r=>[r.title,r.score]));
  const original=await scores(null);
  const general=await scores({years_experience:3});
  assert.deepEqual(general,original);
  assert.ok((await scores(bank))['Credit Risk Data Analyst']>(await scores({...bank,industry_history:[]}))['Credit Risk Data Analyst']);
});

test('only the signed-in owner is queried, with stale sessions, cancellation and absent schema falling back',async()=>{
  const calls=[];
  let active=true;
  const client={
    from(name){calls.push(name);return this},
    select(fields){calls.push(fields);return this},
    eq(key,value){calls.push([key,value]);return this},
    abortSignal(signal){assert.ok(signal instanceof AbortSignal);return this},
    async maybeSingle(){return {data:bank}}
  };
  const read=careerHistoryReader(client,'one',()=>active);
  assert.deepEqual(await read(),bank);
  assert.deepEqual(calls,['customer_insights','top_industry,industry_history,recent_titles',['owner_id','one']]);
  client.maybeSingle=async()=>{active=false;return {data:bank}};
  assert.equal(await read(),null);
  const count=calls.length;
  assert.equal(await read(),null);
  active=true;
  assert.equal(await read(AbortSignal.abort()),null);
  assert.equal(calls.length,count);
  client.maybeSingle=async()=>({error:{code:'PGRST205'},data:null});
  assert.equal(await read(),null);
  client.maybeSingle=async()=>{throw Error('offline')};
  assert.equal(await read(),null);
});

test('only encode relevant career evidence once per search and never encode years',()=>{
  let calls=0;
  const encode=()=>{calls++;return [1]};
  assert.equal(historyBonus({years_experience:5},{},encode),null);
  const bonus=historyBonus(bank,{},encode);
  assert.equal(bonus({title:'Product Analyst',excerpt:'Retail',v:[1]}),0);
  assert.equal(calls,0);
  for(let i=0;i<3;i++) assert.ok(bonus({title:'Credit Risk Analyst',excerpt:'Banking',v:[1]})>0);
  assert.equal(calls,1);
});
