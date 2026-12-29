import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend,researchPanel,searchBoards} from '../dist/career-research.mjs';

test('explicit search checks details individually and omits withdrawn or changed jobs without sending profile data',async()=>{
  const calls=[];
  const row=(id,title)=>({id,title,location:{name:'Irvine, CA'},absolute_url:'https://job-boards.greenhouse.io/figma/jobs/'+id});
  const postings=[row(1,'Finance Analyst'),row(2,'Finance Associate'),row(3,'Finance Manager')];
  const get=async(url,options)=>{
    calls.push(url);
    assert.equal(options.credentials,'omit');
    assert.equal(options.body,undefined);
    if(url.endsWith('/jobs'))return {ok:true,json:async()=>({jobs:postings})};
    if(url.endsWith('/2'))return {ok:false};
    return {ok:true,json:async()=>({...postings[0],content:'<p>SQL and Excel</p>'})};
  };
  const result=await searchBoards({terms:{finance:[1]},boards:{figma:'Figma'},skills:['sql','excel']},
    {goal:'Finance private-query',skills:['SQL']},get);
  assert.equal(calls.length,4);
  assert.equal(calls.some(url=>url.includes('private-query')),false);
  assert.equal(result.unconfirmed,2);
  assert.deepEqual(result.jobs.map(x=>x.id),['figma:1']);
  assert.deepEqual(result.jobs[0].skills,['sql','excel']);
});

const now = Date.parse('2026-12-16T11:00:00Z');
const stamp = new Date(now-1000).toISOString();
const job=(id,title,v)=>({id:'figma:'+id,title,company:'Figma',location:'Irvine, CA',skills:[],v,
  checked:stamp,url:'https://boards.greenhouse.io/figma/jobs/'+id});
const data={terms:{finance:[10000,0],marketing:[0,10000]},sources:[{company:'Figma',checked:stamp,count:2}],
  jobs:[job(1,'Growth Associate',[0,10000]),job(2,'Investment Associate',[10000,0])]};
test('career goal alone changes results through the learned projection, without exact title matches',()=>{
  assert.equal(recommend(data,{goal:'marketing'},now)[0].job.title,'Growth Associate');
  assert.equal(recommend(data,{goal:'finance'},now)[0].job.title,'Investment Associate');
  assert.deepEqual(recommend(data,{goal:'carpentry'},now),[]);
});
test('invalid destinations, closed roles, duplicates and expired snapshots cannot fill the shortlist',()=>{
  const j=data.jobs[1];
  const rows=[{...j,url:'https://boards.greenhouse.io.evil.test/figma/jobs/2'},
    {...j,url:'https://boards.greenhouse.io/figma/jobs/5'},
    {...j,url:j.url+'?gh_jid=5'},
    {...j,deadline:stamp},{...j,checked:new Date(now-86400000).toISOString()}];
  assert.deepEqual(recommend({...data,jobs:rows},{goal:'finance'},now),[]);
  assert.equal(recommend({...data,jobs:[j,{...j}]},{goal:'finance'},now).length,1);
});
test('locations and skills affect ranking and the panel escapes untrusted board text',()=>{
  const j1={...job(3,'Data Analyst',[10000,0]),company:'Example',location:'Portland, OR'};
  const j2={...job(4,'Data Analyst <img onerror=bad>',[10000,0]),skills:['sql']};
  const i={...data,jobs:[j1,j2]};
  const p={goal:'Data Analyst',skills:['SQL'],location:'Orange County'};
  assert.equal(recommend(i,p,now)[0].job.id,'figma:4');
  const html=researchPanel(i,p,now);
  assert.match(html,/Skills mentioned: sql/);
  assert.match(html,/Preferred area listed/);
  assert.doesNotMatch(html,/<img/);
});
test('failed posting checks do not suggest changing a valid profile',()=>{
  const empty={...data,jobs:[]};
  const failed=researchPanel({...empty,unconfirmed:2},{goal:'finance'},now);
  assert.match(failed,/Could not verify/);
  assert.doesNotMatch(failed,/No relevant openings/);
  assert.match(researchPanel(empty,{goal:'finance'},now),/No relevant openings/);
});
test('an exact title match still counts when the title has no learned vector',()=>{
  const jobs=[job(5,'Quant',[])];
  assert.equal(recommend({...data,jobs},{goal:'finance quant'},now).length,1);
});
test('target titles, custom cities, opportunity and work mode rerank roles with visible evidence',()=>{
  const jobs=[{...job(1,'Data Analyst',[]),location:'Miami'},
    {...job(2,'Data Analyst Intern',[]),location:'Seattle, WA · Remote'},
    {...job(3,'Data Engineer',[]),company:'Example',location:'Irvine'}];
  const index={...data,jobs};
  const p={goal:'Data',roles:'Analyst',location:'Portland, Seattle',mode:'Remote',opportunity:'Internship',availability:'2027-05'};
  const [best,second]=recommend(index,p,now);
  assert.equal(best.job.id,'figma:2');
  assert.match(best.reasons.join(' '),/Target title terms: analyst.*Preferred area.*Internship.*Remote/);
  assert.match(best.cautions.join(' '),/May 2027/);
  assert.match(second.cautions.join(' '),/Preferred location not confirmed/);
  assert.equal(recommend(index,{goal:'Data',roles:'Engineer'},now)[0].job.id,'figma:3');
});
test('cancelling a search stops further employer requests',async()=>{
  const controller=new AbortController();
  const model={terms:{},boards:{figma:'Figma',sofi:'SoFi',reddit:'Reddit',discord:'Discord',airbnb:'Airbnb'}};
  let calls=0;
  await assert.rejects(searchBoards(model,{},async()=>{
    calls++;
    controller.abort();
    return {ok:true,json:async()=>({jobs:[]})};
  },controller.signal),{name:'AbortError'});
  assert.equal(calls,1);
});

async function doorDash(content) {
  const row={id:55,title:'GTM Engineer, B2B Marketing Technology (Associate Manager, Growth Marketing)',
    location:{name:'United States'},absolute_url:'https://job-boards.greenhouse.io/doordashusa/jobs/55'};
  const calls=[];
  const get=async url=>{
    calls.push(url);
    return {ok:true,json:async()=>url.endsWith('/jobs')?{jobs:[row]}:{...row,content}};
  };
  const profile={goal:'Growth marketing',skills:['SQL','Tableau']};
  const index=await searchBoards({terms:{marketing:[1],tableau:[2]},boards:{doordashusa:'DoorDash'},skills:['sql','tableau']},profile,get);
  const now=Date.now();
  const html=researchPanel(index,profile,now);
  assert.equal(calls.length,2);
  assert.equal(index.jobs.length,1);
  return {html,index,profile,now};
}

test('match details include the end of the posting without feeding it into ranking or the coach',async()=>{
  const prefix='<p>SQL '+('marketing '.repeat(720))+'</p>';
  const {html,index,profile,now}=await doorDash(prefix+
    '<h2>Minimum Qualifications</h2><ul><li>3 years of B2B experience</li></ul>'+
    '<h3>Preferred Qualifications</h3><p>Tableau &amp; CRM</p><h2>Benefits</h2><p>Final benefit.</p>');
  const baseline=await doorDash(prefix);
  const job=index.jobs[0];
  assert.equal(job.excerpt.length,6500);
  assert.deepEqual(job.skills,['sql']);
  assert.equal(JSON.stringify(job).includes('Final benefit.'),false);
  assert.equal(recommend(index,profile,now)[0].score,recommend(baseline.index,profile,baseline.now)[0].score);
  const qualifications=html.match(/<details class="z-more"><summary>Experience and qualifications<\/summary>(.*?)<\/details>/s)?.[1];
  assert.match(qualifications,/3 years of B2B experience.*Tableau &amp; CRM/s);
  assert.doesNotMatch(qualifications,/Final benefit/);
  assert.match(html,/<details class="z-more"><summary>Read full job description<\/summary>.*Final benefit\./s);
  assert.equal((html.match(/Read full job description/g)||[]).length,1);
});

test('encoded board headings, lists and symbols survive without injecting employer markup',async()=>{
  const {html}=await doorDash('&lt;h2&gt;We&amp;#8217;re excited about you because…&lt;/h2&gt;'+
    '&lt;ul&gt;&lt;li&gt;You know SQL &amp;amp; BI.&lt;/li&gt;&lt;/ul&gt;'+
    '&lt;h2&gt;About DoorDash&lt;/h2&gt;&lt;p&gt;Company overview.&lt;/p&gt;'+
    '&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=bad&gt;');
  const block=html.split('Experience and qualifications</summary>')[1]?.split('</details>')[0];
  assert.match(block,/<li>You know SQL &amp; BI\.<\/li>/);
  assert.doesNotMatch(block,/Company overview/);
  assert.doesNotMatch(html,/<img|<script>/i);
  assert.match(html,/Read full job description.*Company overview\./s);
});

test('no labelled requirements gives a clear fallback with the complete original text',async()=>{
  const {html}=await doorDash('Build the CRM.\nUse SQL for < 10 users and > 5 reports.');
  assert.match(html,/Experience and qualifications<\/summary>.*full job description below/s);
  assert.match(html,/Use SQL for &lt; 10 users and &gt; 5 reports\./);
});

test('legacy matches without source text do not present a truncated excerpt as the full description',()=>{
  const html=researchPanel({...data,jobs:[{...job(4,'Finance Analyst',[10000,0]),excerpt:'short text'}]},{goal:'finance'},now);
  assert.doesNotMatch(html,/Read full job description/);
  assert.match(html,/View employer posting/);
});

test('displayed description retains text beyond the raw excerpt limit and ignores HTML comments',async()=>{
  const {html}=await doorDash('<p>Marketing tools</p><!--'+'a'.repeat(100100)+'--><p>Education: BA or equivalent</p><p>Last line of the posting.</p>');
  assert.match(html,/Experience and qualifications<\/summary>.*BA or equivalent/s);
  assert.match(html,/Read full job description<\/summary>.*Last line of the posting\./s);
  const disclosure=html.split('Read full job description</summary>')[1].split('</details>')[0];
  assert.doesNotMatch(disclosure,/a{100}/);
});
