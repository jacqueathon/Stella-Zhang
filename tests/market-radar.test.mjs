import assert from 'node:assert/strict';
import test from 'node:test';
import {localChange,briefingSignals,seasonal,daily,comparisonCard} from '../dist/market-radar.mjs';
import {regionalAtlas} from '../dist/regional-companies.mjs';

const now=Date.parse('2026-12-30T10:00Z');
const employer='DoorDash',profile={university:'UC Irvine',focus:'Marketing & growth'};
const follow={'company:DoorDash':{type:'company'}};
const saved={type:'job',savedAt:'2026-12-20',stage:'Saved',posting:{company:employer,title:'Marketing Analyst',url:'https://example.org/jobs/101'}};
const recent={employer,title:'Marketing Analyst',observed:'2026-12-30',discovered:'2026-12-29T23:00Z',url:'https://example.org/jobs/202'};
const activity={employer,days:[['2026-12-22',102],['2026-12-29',103]]};
const context={profile,leads:{},matches:[],directory:[],following:[],snapshot:regionalAtlas({})};

test('Compare like-for-like local dates and separate demo evidence',()=>{
  const week=localChange(activity,employer,now);
  assert.deepEqual(week,{first:'2026-12-22',last:'2026-12-29',previous:102,count:103,delta:1});
  assert.equal(localChange(activity,'Other',now),null);
  assert.equal(localChange(activity,employer,now+5*86400000),null);
  const missing={employer,days:[['2026-12-24',99],['2026-12-29',103]]};
  assert.equal(localChange(missing,employer,now).delta,undefined);
  assert.equal(localChange({...missing,days:[...missing.days,...missing.days]},employer,now),null);
  assert.equal(localChange(null,employer,now,true).last,'2026-12-24');
});

test('Publication, first discovery and the previous visit are distinct',()=>{
  const matches=[{...recent,company:employer,published:'2026-12-23'}];
  const args={profile,now,rows:[recent],matches,leads:follow,previous:Date.parse('2026-12-27')};
  const signals=briefingSignals(args);
  assert.equal(signals.targeted.length,1);
  assert.equal(signals.atFollowed.length,1);
  assert.equal(signals.newlyPublished.length,0);
  assert.equal(briefingSignals({...args,matches:[{...matches[0],published:'2026-12-30'}]}).newlyPublished.length,1);
  assert.equal(briefingSignals({...args,previous:now-1000}).atFollowed.length,0);
  assert.equal(briefingSignals({...args,rows:[{...recent,discovered:'2027-01-02'}]}).targeted.length,0);
  assert.match(daily(args,[recent],[],now),/first spotted this role on 29 Dec 2026/);
});

test('Only later, distinct links to the same employer and title are possible repeat adverts',()=>{
  const leads={...follow,saved};
  const args={profile,leads,now};
  assert.equal(briefingSignals({...args,rows:[recent]}).repeated.length,1);
  for(const patch of [{employer:'Other'},{title:'Data Analyst'},{url:saved.posting.url+'?ref=feed'},{discovered:'2026-12-19'},{url:'javascript:alert(1)'}]){
    assert.equal(briefingSignals({...args,rows:[{...recent,...patch}]}).repeated.length,0);
  }
  assert.match(daily({...context,leads},[recent],[],now),/DoorDash has a second link for the same job title/);
});

test('School evidence and repeated skills use distinct role evidence',()=>{
  const contacts=[{company:'Test',title:'Guest at UCI'},{company:employer,name:'Peer',education:{schools:['University of California, Irvine']}}];
  const args={profile,directory:contacts,matches:[{skills:['SQL','sql']},{skills:['sql','Python']}],now};
  const result=briefingSignals(args);
  assert.deepEqual(result.contacts,[contacts[1]]);
  assert.deepEqual(result.practice,['sql',2]);
  assert.equal(briefingSignals({...args,matches:args.matches.slice(0,1)}).practice,undefined);
  assert.deepEqual(briefingSignals({...args,profile:{}}).contacts,[]);
});

test('The briefing is usable without data and escapes names and skill values',()=>{
  const empty=daily(context,[],[],now);
  assert.match(empty,/My matches/);
  assert.match(empty,/Hiring Radar/);
  assert.doesNotMatch(empty,/0 matches|published|0 local/);
  const html=daily({...context,directory:[{company:'A',name:'<script>',id:'x" onclick="y',school:'UCI'}]},[],[],now);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>|" onclick="/);
});

test('Counts, company evidence and actions refer to the selected employer only',()=>{
  const hiring_at='2026-12-30T09:00Z',row={employer,hiring_at,openings:110,departments:{marketing:17,other:93},
    edition:{employer,as_of:hiring_at,lead:'Company update',facts:[{date:'2026-12-29',title:'Retail partnership',fact:'New contract',url:'https://example.org/update'}],
      chart:null,reading:'New activity',work:'Work may vary',hypotheses:[],question:'What changed?'}};
  const html=comparisonCard({...context,following:[employer]},employer,now,activity,[row]);
  assert.match(html,/103<\/b> on 29 Dec 2026/);
  assert.match(html,/110 tracked adverts/);
  assert.match(html,/marketing <b>17/);
  assert.match(html,/Retail partnership/);
  assert.match(html,/aria-pressed="true"/);
  assert.match(html,/data-action="radar-jobs" data-company="DoorDash"/);
  for(const patch of [{employer:'Other'},{hiring_at:'2026-12-27'},{openings:89}]){
    assert.doesNotMatch(comparisonCard(context,employer,now,activity,[{...row,...patch}]),/110 tracked adverts|Retail partnership/);
  }
});

test('Quarterly evidence is a partial sample and cannot leak across employers',()=>{
  const data={employer,calculated:'2026-12-30',seasonal:{year:2027,quarters:{1:{kind:'sample',periods:[[2026,4,2,1]]}}}};
  assert.match(seasonal(data,employer,now),/Q1 2026 <b>4/);
  assert.match(seasonal(data,employer,now),/Partial archive/);
  assert.equal(seasonal(data,'Other',now),'');
  assert.equal(seasonal(data,employer,now+3*86400000),'');
});

test('First visit gives one dated example with an actionable role filter and no invented fit',()=>{
  const role={...recent,title:'Engineer "one" <script>'};
  const html=daily(context,[role],[['DoorDash',localChange(activity,employer,now)]],now);
  assert.match(html,/first spotted this role on 29 Dec 2026/);
  assert.match(html,/data-action="radar-jobs" data-company="DoorDash" data-keywords="Engineer &quot;one&quot; &lt;script&gt;"/);
  assert.doesNotMatch(html,/From your matches|<script>/);
});

test('Account uses bounded, unfiltered requests, demo is isolated and sign-out invalidates cache',async()=>{
  const types=new Map();
  const old=Object.fromEntries(['document','customElements','HTMLElement','localStorage'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const set=(k,v)=>Object.defineProperty(globalThis,k,{configurable:true,value:v});
  try{
    set('customElements',{get:n=>types.get(n),define:(n,C)=>types.set(n,C)});
    set('document',{activeElement:null});
    set('localStorage',{getItem(){throw Error('storage unavailable')}});
    set('HTMLElement',class{
      isConnected=true;
      body={contains:()=>false,innerHTML:''};
      querySelector(){return this.body;}
      addEventListener(){}
    });
    const {market,configureMarket}=await import('../dist/market-radar.mjs?mock');
    const calls=[],names=[];
    const readers={
      readFeed:async parameters=>{calls.push(parameters);return {data:{rows:[]}};},
      readActivity:async ({p_employer})=>{names.push(p_employer);return null;}
    };
    const mount=async(customer,leads={})=>{
      const code=market({customer,state:{profile:{...profile,id:'local-test',name:'Private'},leads}},'home');
      const el=new (types.get('hs-market'))();
      el.dataset={render:code.match(/data-render="(\d+)"/)[1]};
      el.connectedCallback();
      await new Promise(resolve=>setImmediate(resolve));
      return el;
    };
    configureMarket(readers);
    const preview=await mount(null);
    assert.match(preview.body.innerHTML,/Archived example/);
    assert.equal(calls.length,0);
    const companies=Object.fromEntries(['One','Two','Three','Four'].map(n=>['company:'+n,{type:'company'}]));
    const first=await mount(true,companies);
    assert.match(first.body.innerHTML,/following 4 employers/);
    assert.deepEqual(names,['One','Two','Three']);
    await mount(true);
    assert.deepEqual(calls,[{company:'',place:'',keywords:'',page_number:1}]);
    configureMarket(null);
    configureMarket(readers);
    await mount(true);
    assert.equal(calls.length,2);
    configureMarket(null);
  }finally{
    for(const [name,desc] of Object.entries(old)){
      if(desc)Object.defineProperty(globalThis,name,desc);
      else delete globalThis[name];
    }
  }
});

test('A discussion or job advert is never promoted to the news field',()=>{
  const snapshot={companies:{[employer]:{evidence:['forum','job']}},evidence:[
    {id:'forum',url:'https://www.reddit.com/r/sample',fact:'Unverified discussion',published:'2026-12-30'},
    {id:'job',url:'https://jobs.example.com/1',fact:'Current advert',published:'2026-12-30'}
  ]};
  const html=comparisonCard({...context,snapshot},employer,now,null,null);
  assert.doesNotMatch(html,/Unverified discussion|Current advert/);
});

test('Remembered links which differ only by Greenhouse domain are not reposts',()=>{
  const posting={...saved.posting,url:'https://boards.greenhouse.io/company/jobs/1234'};
  const row={...recent,url:'https://job-boards.greenhouse.io/company/jobs/1234?src=test'};
  assert.deepEqual(briefingSignals({now,profile,leads:{lead:{...saved,posting}},rows:[row]}).repeated,[]);
});

test('Radar draws only comparable weekly observations, keeping counts and missing quarters distinct',()=>{
  const draw=obs=>comparisonCard(context,employer,now,obs,null);
  assert.match(draw(activity),/mr-week.*22 Dec 2026 <b>102.*29 Dec 2026 <b>103/);
  assert.doesNotMatch(draw({...activity,days:activity.days.slice(1)}),/mr-week/);
  assert.doesNotMatch(draw({...activity,employer:'Other'}),/mr-week/);
  const data={employer,calculated:'2026-12-30',seasonal:{year:2027,quarters:{1:{kind:'sample',periods:[[2026,4,2,1]]}}}};
  assert.match(seasonal(data,employer,now),/mr-quarter.*Q4 2025 <b>—.*Q1 2026 <b>4/);
});

test('The guest dashboard never displays private actions, follows or contact counts',()=>{
  const totals={...activity,calculated:'2026-12-30T08:00Z',quarters:[[2025,4,25],[2026,2,104]],
    h1b:[{employer,fy:2025,approvals:15,new_employment:4}]};
  const forecast={year:2027,as_of:totals.calculated,probabilities:[0,.25,.5,1]};
  const guest={...context,guest:true,following:[employer],directory:[{company:employer,name:'Private'}]};
  const html=comparisonCard(guest,employer,now,totals,null,forecast);
  assert.match(html,/Q4 2025 <b>25.*Q1 2026 <b>—.*Q2 2026 <b>104/);
  assert.match(html,/15 approvals · 4 for new employment/);
  assert.match(html,/0%<\/strong>.*100%<\/strong>/);
  assert.match(html,/data-private="follow"/);
  assert.doesNotMatch(html,/Private|1 contact|Following|data-action="save"|data-action="radar-people"/);
  const wrong=comparisonCard(guest,employer,now,{...totals,employer:'Other'},null,{...forecast,as_of:'2026-12-15'});
  assert.doesNotMatch(wrong,/mr-quarter|mr-visa|mr-week|mr-odds/);
});

test('Radar counts canonical employer matches without exposing import data or counting related companies',()=>{
  const person={company:'DoorDash Inc.',name:'Private Name',url:'https://www.linkedin.com/in/private',imported:true};
  const directory=[person,{...person,company:'DoorDash Labs'}];
  const html=comparisonCard({...context,directory},employer,now,null,null);
  assert.match(html,/1 contact in your directory/);
  assert.match(html,/data-action="radar-people" data-company="DoorDash"/);
  assert.doesNotMatch(html,/Private Name|linkedin\.com/);
  const guest=comparisonCard({...context,directory,guest:true},employer,now,null,null);
  assert.doesNotMatch(guest,/contact in your directory|Private Name|linkedin\.com/);
});
