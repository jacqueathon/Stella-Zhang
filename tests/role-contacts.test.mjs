import test from 'node:test';
import assert from 'node:assert/strict';
import {roleContacts} from '../dist/role-contacts.mjs';
import {prioritise} from '../dist/priority-directory.mjs';
import {filterContacts} from '../dist/contacts.mjs';

const now=Date.parse('2027-01-05T12:00:00Z');
const url='https://boards.greenhouse.io/acme/jobs/123';
const row={id:'net-'+'a'.repeat(24),name:'Example Person',title:'Marketing Manager',city:'Irvine',company:'Acme',
  checked_on:'2027-01-02',expires_at:'2027-02-01T00:00:00+00:00',executive:false,uci_graduate:false,
  source_url:'https://example.org/team',linkedin_url:'https://www.linkedin.com/in/synthetic',scope_urls:[]};
const adapt=(fields={})=>roleContacts([],[{...row,...fields}],now);
const job={url,title:'Marketing Analyst',company:'Acme',location:'Irvine'};
const profile={goal:'Marketing',skills:['advertising'],university:'UCI'};
test('member projections contain no review metadata and carry degree evidence only for confirmed graduates',()=>{
  const [p]=adapt({private_notes:'never',review_jobs:[7],profile_id:'never',uci_graduate:true});
  assert.equal(p.linkedin.url,row.linkedin_url);
  assert.deepEqual(p.education.schools,['University of California, Irvine']);
  assert.equal(adapt()[0].education,null);
  assert.equal(JSON.stringify(p).includes('never'),false);
  assert.equal(filterContacts([p],{},'acme Irvine marketing',false).visible.length,1);
});
test('malformed, expired, unscoped undated and ambiguous contacts are ignored',()=>{
  for(const bad of [{source_url:'javascript:alert(1)'},{source_url:'https://example.org@evil.test/page'},
    {source_url:'https://example.org/\\bad'},{linkedin_url:row.linkedin_url+'?foo=true'},
    {expires_at:new Date(now).toISOString()},{checked_on:null},{checked_on:'2027-01-06'},{checked_on:'2026-02-30'},
    {id:'unsafe"'},{scope_urls:['https://evil.test/123']},{scope_urls:[123]},{executive:null},{uci_graduate:'Study only'}]){
    assert.equal(adapt(bad).length,0,JSON.stringify(bad));
  }
  assert.deepEqual(roleContacts([],[row,{...row,id:'net-'+'b'.repeat(24),name:'Conflict'}],now),[]);
  assert.deepEqual(roleContacts([],[null,{},false],now),[]);
});
test('existing links, identities and dated interviews win without mutating earlier records',()=>{
  const [p]=adapt(), frozen=Object.freeze({...p,id:'original'});
  for(const extra of [{name:'Other'},{linkedin_url:row.linkedin_url+'1'}])
    assert.deepEqual(roleContacts([frozen],[{...row,...extra}],now),[frozen]);
  const past=[{profile:row.linkedin_url,source:row.source_url}];
  assert.deepEqual(roleContacts([],[row],now,past),[]);
});
test('scope, expiry and leadership also limit personalised employer credit',()=>{
  const scoped=adapt({checked_on:null,scope_urls:[url]});
  const other={...job,url:url+'4'};
  assert.equal(scoped[0].lastChecked,'');
  const rank=jobs=>prioritise(scoped,profile,jobs,[],now)[0].priority;
  assert.equal(rank([other]).reasons.some(s=>s.includes('Saved job')),false);
  assert.equal(rank([other,job]).reasons.some(s=>s.includes('Saved job')),true);
  assert.equal(prioritise(scoped,profile,[job],[],Date.parse(row.expires_at)).length,0);
  assert.equal(prioritise(adapt({executive:true}),profile,[job],[],now)[0].priority.points,0);
  assert.ok(prioritise(adapt(),profile,[job],[],now)[0].priority.points>0);
});

test('both database and client timestamps expire at the same UTC instant',()=>{
  const [p]=adapt({expires_at:'2027-02-01 00:00:00.000000+00'});
  assert.equal(p.v45.expires,adapt()[0].v45.expires);
  assert.equal(adapt({expires_at:'2027-02-30T12:00:00Z'}).length,0);
  assert.equal(adapt({expires_at:'2027-02-01 00:00:00'}).length,0);
});

test('a university system name alone does not give a specific campus credit',()=>{
  const people=adapt({uci_graduate:true});
  const points=university=>prioritise(people,{university},[],[],now)[0].priority.points;
  assert.equal(points('University of California'),0);
  assert.equal(points('UCLA'),0);
  assert.equal(points('UCI'),15);
});
