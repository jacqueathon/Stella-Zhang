import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDiscovery,discoverPeople,discoveryCard,filterDiscovery} from '../dist/network-discovery.mjs';
import {routeForHistory} from '../dist/dashboard-history.mjs';
import {directoryPeople} from '../dist/priority-directory.mjs';

const today='2026-12-29';
const past={name:'Demo Speaker',title:'Senior Marketing Analyst',company:'Example',
  event_date:'2024-05-17',checked_on:today,topic:'Panel & workshop',
  source_url:'https://ics.uci.edu/event/demo/',linkedin_url:'https://www.linkedin.com/in/synthetic'};
const lead={id:'net-'+'a'.repeat(24),name:'Demo Leader',title:'Chief Sales Officer',
  kind:'leadership',company:'Rivian',source_url:'https://rivian.com/our-company',
  checked_on:'2026-12-26',school:'',topic:'Executive leadership'};
const current=directoryPeople([],[lead]);
const sample=['Account Executive','Marketing Analyst','Senior Financial Analyst','Operations Manager','Recruiter','Brand Manager'].map((title,i)=>({
  ...past,title,company:'Team '+i,name:'Test Person '+i,linkedin_url:i===5?null:past.linkedin_url+i
}));

test('reviewed programmes supply cross-employer results without jobs, a profile or connections',()=>{
  const contacts=discoverPeople([],sample,today);
  assert.equal(contacts.length,sample.length);
  assert.equal(filterDiscovery(contacts,{direct:true}).length,sample.filter(p=>p.linkedin_url).length);
  for(const field of ['Sales','Marketing','Finance','Data & analytics','Operations','Human resources']){
    assert.ok(filterDiscovery(contacts,{fields:[field],direct:true}).length,field);
  }
  assert.ok(filterDiscovery(contacts,{fields:['Finance'],level:'Practitioners'}).length);
  assert.ok(contacts.every(p=>p.past));
});

test('multiple fields match any selected function and combine with other filters',()=>{
  const contacts=discoverPeople([...current,{own:true,directory:true,...lead}], [past],today);
  assert.equal(contacts.length,2);
  assert.equal(contacts[0].name,past.name);
  assert.equal(filterDiscovery(contacts,{fields:['Marketing','Data & analytics']}).length,1);
  assert.equal(filterDiscovery(contacts,{fields:['Finance','Sales'],industry:'Automotive',level:'Leaders',source:'directory'}).length,1);
  assert.equal(filterDiscovery(contacts,{query:'  aNALyst  example ',source:'archive',direct:true}).length,1);
  assert.equal(filterDiscovery(contacts,{query:'analytics',source:'directory'}).length,0);
  assert.equal(filterDiscovery(contacts,{query:'Rivian',direct:true}).length,0);
  assert.equal(filterDiscovery(contacts,{fields:['Finance']}).length,0);
  assert.deepEqual(routeForHistory({view:'network',networkTab:'discover',query:'private'}),{
    view:'network',networkTab:'discover',jobTab:'live',dossierId:null});
});

test('archive is rolling, date checked, and limited to the approved university programmes',()=>{
  for(const patch of [{event_date:'2021-12-28'},{event_date:today},{event_date:'2027-01-04'},
    {event_date:'2024-02-31'},{checked_on:'2026-12-30'},{checked_on:'2024-04-30'},
    {source_url:'https://ics.uci.edu.evil.example/event/a/'},{source_url:'https://merage.uci.edu/events/2024/02/demo.html'},
    {source_url:'https://ics.uci.edu/event/%2f'},{source_url:'https://ics.uci.edu/event/a/?q=1'},{title:''}]){
    assert.equal(discoverPeople([],[{...past,...patch}],today).length,0,JSON.stringify(patch));
  }
  assert.equal(discoverPeople([],[{...past,event_date:'2021-12-29'}],today).length,1);
  assert.equal(discoverPeople([],[{...past,event_date:'2019-02-28',checked_on:'2024-02-28'}],'2024-02-29').length,1);
});

test('current record wins without borrowing stale links and duplicate link ownership fails closed',()=>{
  const rows=discoverPeople(current,[{...past,name:lead.name,company:lead.company}],today);
  assert.equal(rows.length,1);
  assert.equal(rows[0].title,lead.title);
  assert.equal(rows[0].profile,null);
  assert.equal(rows[0].source,lead.source_url);
  const a=discoverPeople([],[past,{...past,name:'Second Speaker',linkedin_url:past.linkedin_url.toUpperCase().replace('HTTPS://WWW.LINKEDIN.COM/IN/','https://www.linkedin.com/in/')}],today);
  assert.equal(a.length,2);
  assert.ok(a.every(p=>p.profile===null));
  const [latest]=discoverPeople([],[past,{...past,title:'New title',event_date:'2024-06-02',linkedin_url:past.linkedin_url+'2'}],today);
  assert.equal(latest.profile,null);
  assert.equal(latest.title,'New title');
});

test('profile and manual search are distinct, dated and escaped; sources are preserved',()=>{
  const [p]=discoverPeople([],[past],today);
  const html=discoveryCard(p);
  assert.ok(html.includes(past.linkedin_url) && html.includes(past.source_url));
  assert.match(html,/LinkedIn profile/);
  assert.match(html,/Role at event · 17 May 2024/);
  assert.match(html,/Panel &amp; workshop/);
  assert.doesNotMatch(html,/Search LinkedIn/);
  for(const linkedin_url of [null,[],past.linkedin_url+'/about', 'javascript:alert(1)','https://www.linkedin.com/company/a']){
    const [record]=discoverPeople([],[{...past,linkedin_url,name:'Test <b> & Demo'}],today);
    const markup=discoveryCard(record);
    assert.match(markup,/Search LinkedIn/);
    assert.match(markup,/keywords=Test\+%3Cb%3E\+%26\+Demo\+Example/);
    assert.doesNotMatch(markup,/<b>|javascript:/);
    assert.equal((markup.match(/rel="noopener noreferrer"/g)||[]).length,2);
  }
});

test('cards pair the employer with a shared or Discovery logo, never the event host',()=>{
  for(const [person,domain] of [
    [discoverPeople(current,[],today)[0],'rivian.com'],
    [discoverPeople([],[{...past,company:'Grant Thornton'}],today)[0],'grantthornton.com']
  ]){
    const html=discoveryCard(person);
    assert.ok(html.includes('data-logo-domain="'+domain+'"'));
    assert.ok(html.includes('<strong>'+person.company+'</strong>'));
    const [img]=html.match(/<img[^>]+>/g);
    assert.ok(img.includes('domain='+domain+'&amp;sz='));
    assert.match(img,/referrerpolicy="no-referrer"/);
    assert.match(img,/loading="lazy"/);
    assert.match(img,/alt=""/);
    assert.doesNotMatch(img,/uci\.edu|Demo|linkedin/i);
    assert.ok(html.includes(person.source));
  }
});

test('employers with generic favicons have local images with fallback initials',()=>{
  for(const [company,file,initials] of [
    ['Hyundai Capital America','hyundai-capital','HC'],
    ['Metropolitan Water District of Southern California','metropolitan-water','MW'],
    ['National Academy for State Health Policy','nashp','NA'],
    ['Rockwell Automation','rockwell-automation','RA'],
    ['US Army','us-army','UA']
  ]){
    const [person]=discoverPeople([],[{...past,company}],today);
    const html=discoveryCard(person);
    const src='/discovery-logos/'+file+'.png';
    assert.ok(html.includes('src="'+src+'"'));
    assert.ok(html.includes('class="company-initials">'+initials+'</span>'));
    assert.doesNotMatch(html,/www\.google\.com|data-logo-domain/);
    const png=readFileSync(new URL('../dist'+src,import.meta.url));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  }
});

test('ambiguous and unknown employers retain initials without sending a logo request',()=>{
  for(const company of ['Example Company','Grant Thornton Labs','example.org','<bad> "company"','constructor']){
    const [person]=discoverPeople([],[{...past,company}],today);
    const html=discoveryCard(person);
    assert.match(html,/class="company-initials"/);
    assert.doesNotMatch(html,/<img|data-logo-domain|<bad>/);
    if(company==='Example Company')assert.match(html,/>EC<\/span>/);
  }
});

function root(){
  const controls=Object.fromEntries(['query','direct','level','industry','source'].map(name=>[name,{value:'',checked:false}]));
  const form={elements:controls,reset(){for(const field of Object.values(controls)){field.value='';field.checked=false;}}};
  const nodes={form,'[name=industry]':controls.industry};
  return {isConnected:true,querySelector:q=>nodes[q]??={},querySelectorAll:()=>[],
    click(data){this.onclick({target:{closest:()=>({dataset:data,hasAttribute:key=>key in data})}});}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('lazy, session-scoped reads, filtering, pagination and resets use no second request',async()=>{
  let calls=0;
  const day=new Date(Date.now()-86400000).toISOString().slice(0,10);
  const rows=Array.from({length:14},(_,i)=>({...past,event_date:day,checked_on:day,name:'Demo '+i,linkedin_url:past.linkedin_url+i}));
  const ui=createDiscovery(async()=>{calls++;return rows;});
  assert.equal(calls,0);
  const page=root();
  ui.mount(page,[]);
  await tick();
  const cards=()=>page.querySelector('.nd-results').innerHTML;
  assert.equal(cards().split('<article').length-1,12);
  page.click({'data-more':true});
  assert.equal(cards().split('<article').length-1,14);
  const form=page.querySelector('form');
  form.elements.query.value='nonexistent';
  form.oninput();
  assert.match(cards(),/No matches/);
  page.click({'data-clear':true});
  assert.match(cards(),/Demo/);
  page.click({field:'Sales'});
  assert.match(cards(),/No matches/);
  ui.mount(root(),[]);
  await tick();
  assert.equal(calls,1);
});

test('a failed archive read preserves the directory and a late response cannot populate a new session',async()=>{
  const first=root(), second=root();
  const visible=directoryPeople([],[{...lead,checked_on:new Date().toISOString().slice(0,10)}]);
  let finish;
  const old=createDiscovery(()=>new Promise(resolve=>{finish=resolve;}));
  old.mount(first,visible);
  await tick();
  old.dispose();
  const next=createDiscovery(async()=>{throw Error('no table');});
  next.mount(second,visible);
  finish([past]);
  await tick();
  assert.match(second.querySelector('.nd-note').textContent,/unavailable/);
  assert.match(second.querySelector('.nd-results').innerHTML,/Demo Leader/);
  assert.doesNotMatch(second.querySelector('.nd-results').innerHTML,/Demo Speaker/);
});
