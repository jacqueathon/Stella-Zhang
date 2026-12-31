import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recommend,researchPanel} from '../dist/career-research.mjs';
import {readFit,matchHeader} from '../dist/hissy/workspace.mjs';
import {listing,savedListing} from '../dist/job-feed.mjs';
import {installDetails} from '../dist/job-detail.mjs';
import {postingIdentity,findListing} from '../dist/job-resolve.mjs';
import {assessFit,experienceLine,roleSummary,configureRoleJourney,archiveSummary} from '../dist/job-journey.mjs';
import {jobs,profiles} from '../dist/data.mjs';

// Synthetic responses for the public board ID from the review. The opaque
// catalogue ID is deliberately different from the employer's public ID.
const title='GTM Engineer, B2B Marketing Technology (Associate Manager, Growth Marketing)';
const company='DoorDash',url='https://job-boards.greenhouse.io/doordashusa/jobs/8510190';
const profile={skills:['Python','SQL'],goal:'Growth marketing',experience:'Analysed campaign performance with SQL.',opportunity:'New graduate'};
const row={id:'catalogue-record',url,title,employer:company,location:'Los Angeles'};
const job={...row,id:'doordashusa:8510190',company,skills:['sql','python'],v:[],checked:'2026-12-30T20:00:00Z'};
const description='Build integrations for growth marketing.\n5+ years of relevant experience, including 2+ years in production automation.';
const detail={description,review_fields:[],analysis:{skills:['Python','SQL','JavaScript','Salesforce','Snowflake']}};
const overview={context:'Connect customer data with the warehouse.',question:'Which integration needs the most attention?'};
const options={profile,resume:()=>'private sample SQL',contacts:j=>'<p>Ask an alum at '+j.company+'</p>'};
function mount(route,read){
  const listeners={};
  const slot=()=>({innerHTML:''});
  const story={getAttribute:k=>({'role-title':title,employer:company}[k]),draw(){this.rendered=this.overview;},
    setRole(d,matched,other){Object.assign(this,{description:d,skills:matched,other});}};
  const nodes={'z-job-context':story,'[data-role-body]':slot(),'[data-role-summary]':slot(),
    '[data-role-contact]':slot(),'[data-role-state]':slot()};
  const dataset=route==='matches'?{matchUrl:url}:route==='saved'?{posting:url,savedRole:''}:{posting:url,job:row.id};
  const panel={dataset,matches:()=>true,querySelector:s=>nodes[s]||null,open:true};
  const root={contains:p=>p===panel,addEventListener:(name,cb)=>listeners[name]=cb,removeEventListener:()=>{}};
  const stop=installDetails(root,read);
  return {nodes,story,panel,stop,open:()=>listeners.toggle({target:panel})};
}
test('the same vacancy receives identical details, evidence, skills, interview question and contacts from all four routes',async t=>{
  configureRoleJourney(options);
  t.after(()=>configureRoleJourney(null));
  const snapshots=[];
  for(const route of ['explore','matches','saved','company']){
    const calls=[];
    const read=async req=>{
      calls.push(req);
      if(req.z12)return overview;
      if(req.listing_id)return {data:detail,profileSkills:profile.skills};
      return {data:{rows:[row],total:1}};
    };
    const {nodes,story,panel,stop,open}=mount(route,read);
    assert.equal(calls.length,0);
    await open();
    assert.equal(panel.dataset.roleState,'ready');
    const fit=readFit(job,profile,story);
    assert.deepEqual(fit.matched,['Python','SQL']);
    assert.deepEqual(fit.missing,['JavaScript','Salesforce','Snowflake']);
    assert.deepEqual(story.rendered,overview);
    assert.deepEqual(calls.slice(-2),[{listing_id:row.id},{z12:{p_action:'overview',p_url:url,p_listing_id:row.id}}]);
    assert.doesNotMatch(JSON.stringify(calls),/private sample|campaign performance|Python|p_action":"request/);
    assert.match(nodes['[data-role-summary]'].innerHTML,/Stretch opportunity.*5\+ years.*2\+ years.*workflow.*Find more accessible alternatives/s);
    assert.match(nodes['[data-role-contact]'].innerHTML,/DoorDash/);
    snapshots.push([nodes,fit]);
    stop();
  }
  for(const value of snapshots)assert.equal(JSON.stringify(value),JSON.stringify(snapshots[0]));
});
test('the four routes keep URL identity, original board rank and only one employer description',()=>{
  const index={sources:[],jobs:[job],terms:{}};
  const now=Date.parse(job.checked),before=JSON.stringify(recommend(index,profile,now));
  const matches=researchPanel(index,profile,now,true,null,matchHeader);
  assert.match(matches,/data-match-url="https:\/\/job-boards.greenhouse.io\/doordashusa\/jobs\/8510190"/);
  assert.match(listing(row),/data-job="catalogue-record"/);
  assert.doesNotMatch(savedListing(row),/data-job="catalogue-record"/);
  assert.match(savedListing(row),/data-saved-role/);
  assert.equal(savedListing({...row,url:'https://evil.example/jobs/8510190'}),'');
  assert.equal(JSON.stringify(recommend(index,profile,now)),before);
});
test('never resolve by similar role title, mismatched board, title, ID or confusing query string',async()=>{
  const signal=new AbortController().signal;
  const resolve=rows=>findListing(job,async()=>({data:{rows,total:rows.length}}),signal);
  const alias=url.replace('job-boards','boards');
  assert.equal(postingIdentity(alias),postingIdentity(url));
  assert.equal(postingIdentity(alias+'?gh_jid=999'),'');
  for(const bad of [{url:url+'2'},{url:url.replace('doordashusa','figma')},{employer:'Impostor'},{title:title+' II'},{id:null}]){
    assert.equal(await resolve([{...row,...bad}]),null);
  }
  assert.equal(await resolve([row,{...row,id:'other'}]),null);
  assert.equal((await resolve([{...row,url:alias+'?gh_src=source'}])).id,row.id);
});
test('no approved story, request failure and missing catalogue record have distinct states',async()=>{
  for(const [state,response] of [['basic',null],['unavailable',new Error()],['unmatched',[]]]){
    const {open,panel,story,stop}=mount('matches',async req=>{
      if(req.z12){if(response instanceof Error)throw response; return response;}
      if(req.listing_id)return {data:detail,profileSkills:profile.skills};
      return {data:{rows:Array.isArray(response)?[]:[row],total:1}};
    });
    await open();
    assert.equal(panel.dataset.roleState,state);
    assert.equal(story.rendered,undefined);
    stop();
  }
});
test('a disposed or switched account never receives delayed results',async()=>{
  let resolve;
  const {panel,open,stop,story}=mount('explore',()=>new Promise(r=>resolve=r));
  const pending=open();
  assert.equal(panel.dataset.roleState,'loading');
  stop();
  resolve({data:detail,profileSkills:profile.skills});
  await pending;
  assert.equal(story.description,undefined);
});
test('a source under skills review does not leak matching tags',async()=>{
  const {nodes,story,open,stop}=mount('explore',async req=>req.z12?overview:
    {data:{...detail,review_fields:['skills']},profileSkills:profile.skills});
  await open();
  assert.deepEqual(story.skills,[]);
  assert.doesNotMatch(nodes['[data-role-body]'].innerHTML,/Snowflake/);
  assert.match(nodes['[data-role-summary]'].innerHTML,/Insufficient information/);
  stop();
});
test('Chipotle sample distinguishes three matched tags from four years of specialist work',()=>{
  const source=jobs.find(item=>item.id==='chipotle-brand');
  assert.match(archiveSummary(source,{...profiles[0],focus:'Marketing & growth',skills:['Marketing','Campaigns','Excel','Customer insights']}),/Stretch opportunity.*Four years of CPG or food brand management/s);
});
test('fit explains the available evidence and escapes employer content without echoing full résumés',()=>{
  const base={profile,title,description:'Build integrations.',matched:['SQL','Python'],resume:'Contact me at <private>. SQL reporting'};
  assert.equal(assessFit({...base,title:'Marketing Analyst'}).status,'Strong opportunity');
  assert.equal(assessFit({...base,title:'Marketing Analyst',matched:['SQL']}).status,'Worth exploring');
  assert.equal(assessFit({...base,description:''}).status,'Insufficient information');
  assert.equal(assessFit({...base,description}).status,'Stretch opportunity');
  assert.equal(experienceLine('Our company has 40 years of experience.\nPreferred qualifications\n7 years of experience.'),null);
  const html=roleSummary({...base,description:'5 years of work experience with <script>alert()</script>.'});
  assert.doesNotMatch(html,/<script|Contact me|private/);
  assert.match(html,/&lt;script&gt;/);
});
test('no private, held, stale, unpublished or unrelated overview can replace the posting',async()=>{
  for(const bad of [{state:'held'},{status:'private'},{published:false},{stale:true},{listing_id:'unrelated'},
    {url:url+'99'},{verdict:'red'},{visibility:'private'},{question:''}]){
    const {open,stop,story,panel}=mount('explore',async req=>req.z12?{...overview,...bad}:
      {data:detail,profileSkills:profile.skills});
    await open();
    assert.equal(panel.dataset.roleState,'basic');
    assert.equal(story.overview,undefined);
    stop();
  }
});
test('a missed board match cannot trigger a personal report or disclose profile details',async t=>{
  configureRoleJourney(options);
  t.after(()=>configureRoleJourney(null));
  const calls=[];
  const {nodes,open,stop}=mount('saved',async req=>{
    calls.push(req);
    return {data:{rows:[{...row,url:url+'0'}],total:1}};
  });
  await open();
  assert.deepEqual(calls,[{keywords:title,company,place:'',page_number:1}]);
  assert.match(nodes['[data-role-summary]'].innerHTML,/Insufficient information/);
  stop();
});
test('title-only retry after an empty employer search still verifies identity and respects the three-read limit',async()=>{
  const calls=[];
  const listing=await findListing({...job,company:'DOORDASH'},async q=>{
    calls.push(q);
    return {data:q.company?{total:0,rows:[]}:{total:1,rows:[row]}};
  },new AbortController().signal);
  assert.equal(listing.id,row.id);
  assert.deepEqual(calls.map(q=>q.company),['DOORDASH','']);
  let count=0;
  const missed=await findListing(job,async()=>{
    count++;
    return {data:{total:200,rows:[{...row,url:url+'1'}]}};
  },new AbortController().signal);
  assert.equal(missed,null);
  assert.equal(count,3);
});
test('verified tags stay visible without a saved profile and withheld tags stay private',async()=>{
  for(const held of [false,true]){
    const {open,stop,story}=mount('explore',async q=>q.z12?overview:{data:{...detail,review_fields:held?['skills']:[]},profileSkills:[]});
    await open();
    assert.deepEqual(story.other,[]);
    assert.deepEqual(story.skills,[]);
    assert.deepEqual(story.uncomparedSkills,held?[]:detail.analysis.skills);
    stop();
  }
});
