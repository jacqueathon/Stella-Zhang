import test from 'node:test';
import assert from 'node:assert/strict';
import {hydraIntel,briefMarkup,employerDirectory} from '../dist/hydra-intel.mjs';
import {jobPath} from '../dist/job-path.mjs';
import {listing} from '../dist/job-feed.mjs';
import {researchPanel} from '../dist/career-research.mjs';

const now=Date.parse('2026-12-29T04:00Z');
const employer='Rocket Lab';
const fact={date:'2026-11-03',title:'Contract notice',fact:'A sample contract was announced.',
  url:'https://example.org/a?one=1&two=2'};
const facts=[fact,{...fact,title:'New schedule',fact:'The timetable changed.'}];
const hiring_at=new Date(now-60000).toISOString();
const edition={employer,as_of:hiring_at,lead:'The company announced two projects.',facts,chart:null,
  reading:'These are separate projects.',work:'The roles span planning and delivery.',
  hypotheses:[{title:'Testing',body:'One project could need more testing.'},
    {title:'Maintenance',body:'The posts could cover existing work.'}],
  question:'Which project would this role support?'};
const sample={employer,hiring_at,openings:16,
  departments:{unknown:5,engineering:6,finance:3,operations:1,legal:1},edition};
const render=patch=>briefMarkup({...sample,...patch},employer,now);
const renderEdition=patch=>render({edition:{...edition,...patch}});

const bars=['Q2 25','Q3 25','Q4 25','Q1 26','Q2 26','Q3 26'].map((quarter,i)=>({
  quarter,label:(8+i*2).toFixed(1),value:8+i*2,url:'https://example.org/quarter/'+i
}));
const chart={unit:'US$ millions',yoy:'+80%',bars,extra:null};
const renderChart=patch=>renderEdition({chart:{...chart,...patch}});

test('the directory starts at the first returned employer and keeps a valid choice on reopening',()=>{
  const rows=[{employer:'Roku'},{employer:'Figma'}];
  const directory=employerDirectory(rows);
  assert.deepEqual([...directory.names],['Roku','Figma']);
  assert.equal(directory.selected,'Roku');
  assert.equal(employerDirectory(rows,'Figma').selected,'Figma');
  assert.equal(employerDirectory(rows,'Retired employer').selected,'Roku');
  assert.equal(employerDirectory([{employer:'[solidcore]'}]).selected,'[solidcore]');
});

test('an empty, duplicate or malformed directory cannot auto-select an employer',()=>{
  const valid={employer:'Roku'};
  for(const rows of [[],[valid,valid],[null,valid],[valid,{employer:' Bad'}],[{employer:''}]]){
    assert.equal(employerDirectory(rows),null);
  }
});

test('shared live detail paths include the same collapsed brief host, excluding the archive',()=>{
  const job={company:employer,title:'Marketing Analyst',id:'rocketlab:123',location:'Long Beach',
    url:'https://boards.greenhouse.io/rocketlab/jobs/123',skills:['sql'],checked:new Date(now).toISOString(),v:[]};
  const live=researchPanel({sources:[],jobs:[job],terms:{}},{roles:'Marketing Analyst',skills:['SQL']},now,true);
  for(const page of [live,listing({...job,employer}),listing({...job,employer,id:null,remoteText:'Remote'})]){
    assert.equal(page.split(hydraIntel(employer)).length,2);
    assert.match(page,/<hydra-intel hidden employer="Rocket Lab">/);
  }
  assert.doesNotMatch(jobPath(job,'','Archive'),/hydra-intel/);
});

test('the server controls eligibility and both returned names must match exactly',()=>{
  for(const name of ['Action Property Management','Anduril Industries','DoorDash','Figma',
    'Hadrian','Reddit','Rocket Lab','Scale AI','SpaceX','True Anomaly','Roku','[solidcore]'])assert.ok(hydraIntel(name));
  for(const name of ['',' Rocket Lab','Roku ','A\nB',123,null,'<img>','x'.repeat(161)])assert.equal(hydraIntel(name),'');
  assert.equal(render({employer:'Figma'}),'');
  assert.equal(renderEdition({employer:'Figma'}),'');
  const roku={...sample,employer:'Roku',edition:{...edition,employer:'Roku'}};
  assert.ok(briefMarkup(roku,'Roku',now));
  for(const name of ['ROKU','Roku Inc','Rocket Lab'])assert.equal(briefMarkup(roku,name,now),'');
});

test('the Intel disclosure carries the action hints in the existing summary',()=>{
  const summary=render().split('</summary>')[0];
  assert.match(summary,/<details><summary>/);
  assert.match(summary,/<span class="expand">Expand for more<\/span>/);
  assert.match(summary,/<span class="collapse">Show less<\/span>/);
  assert.doesNotMatch(summary,/<button|<a /);
});

test('a collapsed brief shows distinct updates from one source and both hypotheses, without review data',()=>{
  const html=render({review:'PRIVATE_REVIEW',timeline:['PRIVATE_TIMELINE'],
    edition:{...edition,updates:['PRIVATE_LEAD']}});
  for(const v of [edition.lead,edition.reading,edition.work,edition.question,
    ...facts.flatMap(f=>[f.title,f.fact]),...edition.hypotheses.flatMap(h=>[h.title,h.body])]){
    assert.ok(html.includes(v),v);
  }
  assert.equal(html.match(/rel="noopener noreferrer"/g).length,2);
  assert.match(html,/one=1&amp;two=2/);
  assert.doesNotMatch(html,/PRIVATE_|<details\b[^>]*\bopen\b|US\$ millions|example\.org\/quarter/);
  assert.ok(html.indexOf(fact.fact)<html.indexOf(facts[1].fact));
  const third={...fact,title:'Revised scope',fact:'A third project has been proposed.'};
  assert.ok(renderEdition({facts:[...facts,third]}).includes(third.fact));
});

test('all six quarters link to sources and the derived figure links to its additional source',()=>{
  const html=renderChart();
  for(const v of [chart.unit,chart.yoy,...bars.flatMap(b=>[b.label,b.quarter,b.url])]){
    assert.ok(html.includes(v),v);
  }
  assert.equal(html.match(/rel="noopener noreferrer"/g).length,facts.length+bars.length);
  const extra='https://example.org/annual-report';
  const derived=renderChart({extra,bars:bars.map((b,i)=>i===2?{...b,label:b.label+'*'}:b)});
  assert.ok(derived.includes(bars[2].label+'*'));
  assert.ok(derived.includes('href="'+extra+'"'));
});

test('partial charts and invalid numeric values suppress the brief',()=>{
  for(const patch of [{unit:''},{yoy:null},{bars:null},{bars:bars.slice(1)},{bars:[...bars,bars[0]]}]){
    assert.equal(renderChart(patch),'');
  }
  assert.equal(renderChart({bars:[null,...bars.slice(1)]}),'');
  for(const patch of [{label:''},{quarter:null},{value:'8'},{value:-1},{value:Infinity}]){
    assert.equal(renderChart({bars:[{...bars[0],...patch},...bars.slice(1)]}),'');
  }
});

test('title groups use counts and keep unclassified listings visible',()=>{
  const html=render();
  assert.match(html,/16 listings tracked/);
  assert.match(html,/engineering <b>6/);
  assert.match(html,/unclassified <b>5/);
  assert.doesNotMatch(html,/legal <b>/);
  assert.match(render({openings:1,departments:{sales:1}}),/1 listing tracked/);
  for(const patch of [{openings:17},{openings:0},{openings:'16'},{departments:null},
    {departments:{engineering:17,sales:-1}},{departments:{sales:'16'}}])assert.equal(render(patch),'');
});

test('missing, future, stale or incomplete editions suppress the whole card',()=>{
  for(const hiring_at of ['bad',null,new Date(now+1000).toISOString(),new Date(now-36*3600000).toISOString()]){
    assert.equal(render({hiring_at}),'');
  }
  for(const edition of [null,undefined,{}])assert.equal(render({edition}),'');
  for(const patch of [{as_of:'bad'},{as_of:new Date(now+1000).toISOString()},
    {lead:' '},{reading:null},{work:''},{question:null}])assert.equal(renderEdition(patch),'');
  const [first,second]=edition.hypotheses;
  for(const hypotheses of [null,[first],[first,second,first],[first,null],
    [{...first,title:''},second],[first,{...second,body:' '}]])assert.equal(renderEdition({hypotheses}),'');
});

test('a single fact can stand alone when hiring explanations are withheld',()=>{
  const html=renderEdition({facts:[fact],hypotheses:[]});
  assert.ok(html.includes(fact.fact));
  assert.match(html,/What remains unknown/);
  assert.doesNotMatch(html,/Two possible explanations|Hiring hypotheses/);
});

test('year-on-year labels use the reported period ends',()=>{
  const periods=['Jul 25','Oct 25','Jan 26','Apr 26','Jul 26','Oct 26'];
  const html=renderChart({bars:bars.map((b,i)=>({...b,quarter:periods[i]}))});
  assert.match(html,/Oct 2026 vs Oct 2025/);
});

test('editions need one to three distinct, dated facts',()=>{
  const more=[1,2].map(i=>({...fact,title:'Project '+i,fact:'Notice '+i}));
  for(const invalid of [[],null,[null,fact],[fact,fact],[...facts,...more]]){
    assert.equal(renderEdition({facts:invalid}),'');
  }
  for(const patch of [{date:'2026-02-30'},{date:'2027-01-01'},{title:'  '},{fact:null}]){
    assert.equal(renderEdition({facts:[fact,{...facts[1],...patch}]}),'');
  }
});

test('data never becomes executable markup and unsafe sources suppress the brief',()=>{
  const html=renderEdition({question:'<script>doBadThings()</script>',reading:'<img src=x>',
    facts:[{...fact,fact:'Some <b>text</b> & more',title:'<i>Source</i>'},facts[1]]});
  assert.match(html,/Some &lt;b&gt;text&lt;\/b&gt; &amp; more/);
  assert.doesNotMatch(html,/<script|<img src=x>|<i>Source/);
  for(const url of ['javascript:alert(1)','http://example.org/a','https://user@example.org/x',
    '//example.org/a','https://example.org/x" onload="alert(1)','https://example.org/a\\b']){
    assert.equal(renderEdition({facts:[{...fact,url},facts[1]]}),'');
    assert.equal(renderChart({bars:[{...bars[0],url},...bars.slice(1)]}),'');
    assert.equal(renderChart({extra:url}),'');
  }
});
