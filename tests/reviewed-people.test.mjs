import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedContacts} from '../dist/reviewed-people.mjs';
import {discoverPeople,discoveryCard} from '../dist/network-discovery.mjs';
import {conversationStep} from '../dist/conversation-step.mjs';
import {contactsFor} from '../dist/job-network.mjs';

const today='2026-12-31';
const role={id:'net-'+'a'.repeat(24),kind:'portfolio',name:'Sample Example',company:'Example',
  title:'Marketing analyst',topic:'Brand research',source_url:'https://github.com/sample',
  linkedin_url:'https://www.linkedin.com/in/sample',event_date:null,checked_on:today};
const past={...role,id:'net-'+'b'.repeat(24),name:'Prior Example',kind:'speaker',event_date:'2025-03-01',
  source_url:'https://www.cpgguys.com/example/',linkedin_url:role.linkedin_url+'-prior'};

test('interviews stay separate from jobs, portfolio roles remain self-reported on each surface',()=>{
  const {directory,appearances}=reviewedContacts([],[role,past],today);
  assert.deepEqual(directory.map(p=>p.name),[role.name]);
  assert.equal(appearances.length,1);
  const results=discoverPeople(directory,[],today,appearances);
  assert.equal(results.length,2);
  assert.match(discoveryCard(results.find(p=>p.past)),/Role at interview · 1 Mar 2025/);
  assert.doesNotMatch(discoveryCard(results.find(p=>p.past)),/Plan a conversation/);
  assert.match(discoveryCard(results.find(p=>!p.past)),/Self-reported/);
  const job=conversationStep({company:'Example',title:'Marketing analyst'}, {},directory);
  assert.ok(job.includes(role.linkedin_url)&&!job.includes(past.name));
  assert.match(job,/Self-reported/);
  assert.match(contactsFor('Example','Marketing',directory)[0].source,/Self-reported/);
});

test('malformed, unreviewed, future, stale and conflicting profile links are excluded',()=>{
  const empty={directory:[],appearances:[]};
  for(const patch of [{id:'bad'},{kind:'leadership'},{name:''},{title:'  '},{event_date:today},
    {source_url:'https://example.test/path?x=1'},{source_url:'javascript:alert(1)'},
    {source_url:'https://user:pw@example.test/'},{linkedin_url:role.linkedin_url+'?trk=t'},
    {linkedin_url:'https://www.linkedin.com.evil/in/sample'},{checked_on:'2027-01-01'},
    {checked_on:'2026-07-03'},{checked_on:'2026-11-31'}]){
    assert.deepEqual(reviewedContacts([],[{...role,...patch}],today),empty);
  }
  assert.deepEqual(reviewedContacts([],[role,{...past,linkedin_url:role.linkedin_url}],today),empty);
  assert.deepEqual(reviewedContacts([],[null,{},[]],today),empty);
  assert.equal(reviewedContacts([],[{...role,checked_on:'2026-07-04'}],today).directory.length,1);
});

test('an old interview cannot become a current contact or borrow an invalid source',()=>{
  for(const patch of [{event_date:null},{event_date:today},{event_date:'2026-02-31'},
    {event_date:'2026-12-30',checked_on:'2026-12-29'},{source_url:'https://www.cpgguys.com.bad/test/'}]){
    assert.equal(reviewedContacts([],[{...past,...patch}],today).appearances.length,0);
  }
  const {appearances}=reviewedContacts([],[{...past,event_date:'2021-12-29'}],today);
  assert.deepEqual(discoverPeople([],[],today,appearances),[]);
});

test('a missing source or colliding ID never replaces contacts or transfers URLs',()=>{
  const base=[{name:role.name,company:role.company,id:role.id}];
  for(const extra of [null,undefined,{},[role],[{...role,name:'Namesake'}],[{...role,id:past.id}]]){
    assert.deepEqual(reviewedContacts(base,extra,today),{directory:base,appearances:[]});
  }
});
