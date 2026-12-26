import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReader,configureRelease,releaseReader,releaseId} from '../dist/atlas-release.mjs';
import {releasedBrief,jobDetail,installDetails} from '../dist/job-detail.mjs';
import {timelineFor,renderEvidence,insertHeadlines} from '../dist/intel.mjs';

const batch='synthetic-batch',key='listing-1',description='Create SQL reports for the <sales> team. Pay is $32 per hour.';
const job={status:'approved',description_sha256:createHash('sha256').update(description).digest('hex'),
  evidence:[{field:'duty',quote:'Create SQL reports for the <sales> team.'},{field:'pay',quote:'Pay is $32 per hour.'}]};
const feed={batch,key,kind:'job',status:'published',rows:[job]};
const read=(response,body=description)=>createReader(batch,async()=>response)('job',key,body);
test('disabled configuration makes no release calls and leaves job output unchanged',()=>{
  let called=false;
  configureRelease(releaseId ? null : ()=>{called=true});
  assert.equal(releaseReader(),null);
  assert.equal(createReader(null,()=>{}),null);
  assert.doesNotMatch(jobDetail({description}),/atlas-reviewed|data-original-field/);
  assert.equal(called,false);
  configureRelease(null);
});
test('job request sends only batch, kind and listing key and renders escaped, grouped excerpts',async()=>{
  const reader=createReader(batch,async(params,signal)=>{
    assert.deepEqual(params,{p_kind:'job',p_key:key,p_batch:batch});
    assert.ok(signal instanceof AbortSignal);
    return feed;
  });
  const groups=await reader('job',key,description);
  const brief=releasedBrief(groups);
  assert.match(brief.html,/&lt;sales&gt;/);
  assert.match(brief.html,/\$32/);
  assert.doesNotMatch(brief.html,/<sales>|Sponsorship/);
  assert.deepEqual(brief.keys,['responsibilities','pay']);
  assert.doesNotMatch(releasedBrief(groups,['pay']).html,/\$32/);
  assert.equal(releasedBrief(groups,['pay','responsibilities']),null);
});
test('rejects drafts, ambiguous IDs, wrong batches and stale or fabricated excerpts',async()=>{
  for(const patch of [{batch:'old'},{key:'other'},{kind:'company'},{status:'draft'},{rows:[job,job]},
    {rows:[{...job,status:'candidate'}]},{rows:[]},{rows:[{...job,evidence:[{field:'pay',quote:'Pay is $98 per hour.'}]}]},
    {rows:[{...job,evidence:[{field:'__proto__',quote:'Pay is $32 per hour.'}]}]}]){
    assert.equal(await read({...feed,...patch}),null);
  }
  assert.equal(await read(feed,description+' Updated'),null);
});
test('failures and cancellation leave existing content usable',async()=>{
  const controller=new AbortController();
  const cancelled=createReader(batch,async()=>{controller.abort();return feed});
  assert.equal(await cancelled('job',key,description,controller.signal),null);
  assert.equal(await createReader(batch,async()=>{throw Error()})('job',key,description),null);
});
const employer='Example Works',story={employer,status:'approved',published:'2025-03-01',observed:'2025-03-02',
  title:'Example opens a <studio> in California',url:'https://example.org/story'};
const news=(rows)=>createReader(batch,async()=>({...feed,kind:'company',key:employer,rows}))('company',employer);
test('headlines are company-specific, dated, deduplicated and linked safely',async()=>{
  const items=await news([story,{...story,url:story.url+'#more'},...[
    {status:'pending'},{employer:'Other'},{url:'javascript:alert(1)'},{url:'https://user@example.org'},
    {published:'2025-02-30'},{observed:'2099-01-01'}
  ].map((patch,i)=>({...story,title:'Another '+i,url:story.url+i,...patch})),
  {...story,title:'Opening announcement',published:null,url:'https://example.org/new'}]);
  assert.equal(items.length,2);
  assert.match(renderEvidence(items[0]),/&lt;studio&gt;/);
  assert.match(renderEvidence(items[0]),/https:\/\/example.org\/story/);
  assert.deepEqual(timelineFor(items).map(x=>x.dateKind),['Published','Discovered']);
});
test('a late headline is inserted chronologically and keeps the existing evidence buttons',async()=>{
  const node=date=>({dataset:{date},classList:{toggle(){}},style:{setProperty(){}},querySelector(){return this}});
  const first=node('2025-02-01'),last=node('2025-04-01'),inserted=node('2025-03-01');
  const track={children:[first,last],querySelectorAll:()=>[],querySelector:()=>null,
    ownerDocument:{createElement:()=>({content:{firstElementChild:inserted}})},
    insertBefore(n,ref){this.children.splice(this.children.indexOf(ref),0,n)}};
  insertHeadlines(track,await news([story]));
  assert.deepEqual(track.children,[first,inserted,last]);
  assert.equal(inserted.listingEvidence.fact,story.title);
  assert.equal(last.textContent,'3');
});

test('enabled build ignores late company responses and resets readers at sign-out',async t=>{
  const {mkdtemp,cp,rm,readFile,writeFile}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {pathToFileURL}=await import('node:url');
  const dir=await mkdtemp(join(tmpdir(),'atlas-release-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await cp(new URL('../dist/',import.meta.url),dir,{recursive:true,filter:path=>!path.includes('.git/') && (path.endsWith('.mjs')||!path.split('/').pop().includes('.'))});
  const file=join(dir,'atlas-release.mjs');
  await writeFile(file,(await readFile(file,'utf8')).replace(/export const releaseId = [^;]*;/, "export const releaseId = 'synthetic-batch';"));
  const api=await import(pathToFileURL(file));
  const registry=new Map();
  globalThis.HTMLElement=class {};
  globalThis.customElements={get:key=>registry.get(key),define:(key,value)=>registry.set(key,value)};
  t.after(()=>{delete globalThis.HTMLElement;delete globalThis.customElements});
  let finish;
  api.configureRelease(()=>new Promise(resolve=>{finish=resolve}));
  await import(pathToFileURL(join(dir,'intel.mjs')));
  const storyElement=new (registry.get('hs-company-story'))();
  let name=employer,touched=false;
  storyElement.getAttribute=()=>name;
  storyElement.isConnected=true;
  storyElement.querySelector=()=>({querySelectorAll(){touched=true;return []}});
  await storyElement.connectedCallback();
  assert.equal(typeof finish,'function');
  name='Different employer';
  finish({batch,kind:'company',key:employer,status:'published',rows:[story]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(touched,false);
  api.configureRelease(null);
  assert.equal(api.releaseReader(),null);
});

test('jobs-only snapshot skips company traffic and preserves original details',async()=>{
  let calls=0;
  const reader=createReader('jobs-test',async()=>{calls++;return {...feed,batch:'jobs-test'}});
  assert.equal(await reader('company','Employer'),null);
  assert.equal(calls,0);
  const groups=await reader('job',key,description);
  assert.equal(calls,1);
  assert.match(releasedBrief(groups).html,/Selected excerpts/);
  assert.equal(await reader('job',key,description+' updated'),null);
});

test('active job brief leaves existing sections and profile matches in place',async t=>{
  if(!releaseId?.startsWith('jobs-'))return t.skip('requires jobs snapshot');
  const desc='Develop and maintain analytical tools for forecasting.';
  const original='Prepare reports for the planning team.';
  const row={status:'approved',description_sha256:createHash('sha256').update(desc).digest('hex'),
    evidence:[{field:'duty',quote:desc}]};
  let show,added='',notify;
  const ready=new Promise(resolve=>{notify=resolve});
  const anchor={insertAdjacentHTML(position,html){added=html;notify()}};
  let removed=false;
  const target={isConnected:true,querySelector(selector){
    if(selector==='.job-insight > p')return anchor;
    if(selector.includes('data-original-field'))return {closest:()=>null,remove(){removed=true}};
    return null;
  }};
  const panel={open:true,matches:()=>true,dataset:{job:key},querySelector:s=>s==='div'?target:{}};
  const root={contains:()=>true,addEventListener:(name,fn)=>{show=fn},removeEventListener(){}};
  configureRelease(async()=>({batch:releaseId,key,kind:'job',status:'published',rows:[row]}));
  const cleanup=installDetails(root,async()=>({data:{description:desc,review_fields:[],
    analysis:{responsibilities:[original],skills:['SQL']}},profileSkills:['sql']}));
  t.after(()=>{cleanup();configureRelease(null)});
  await show({target:panel});
  await ready;
  assert.ok(target.innerHTML.includes(original));
  assert.ok(target.innerHTML.includes('Also in your profile'));
  assert.ok(added.includes(desc));
  assert.equal(removed,false);
});
