import test from 'node:test';
import assert from 'node:assert/strict';
import {connectionDraft, followupDraft} from '../dist/core.mjs';
import {filterContacts} from '../dist/contacts.mjs';
import {prioritise} from '../dist/priority-directory.mjs';
import {aiMatch, rankLeads, roleKey} from '../dist/lead-ranking.mjs';
import {contactFrom, checkInDraft, connectionRows, normalizeContacts} from '../dist/own-contacts.mjs';

const now = Date.parse('2026-12-31T10:00:00Z');
const profile = {name:'Jo Lee', roles:'Marketing Analyst', focus:'Marketing & growth', university:'UC Irvine', degree:'MSBA'};
const company = 'Example Co';
const job = {title:'Marketing Analyst',company};
const person = {id:'p', name:'Kai Miller', title:'Chief Marketing Officer', company, lastChecked:'2026-12-30', directory:true};
const score = (contact, p=profile, saved=[], live=[]) => rankLeads(prioritise([contact],p,saved,live,now))[0];

test('notes use the listed role without inventing recruiting, school or career status',()=>{
  for (const p of [profile,{name:'Jo Lee',focus:'Data analytics'},{name:'Jo Lee',focus:'Career exploration',roles:'Engineer'}]) {
    const note=connectionDraft(person,p), follow=followupDraft(person,p);
    assert.match(note,/Chief Marketing Officer/);
    assert.match(follow,/Chief Marketing Officer/);
    assert.match(follow,/Example Co/);
    assert.doesNotMatch(note+follow,/talent acquisition|recruit|student|studying|graduation|undefined|career exploration/i);
    assert.ok(note.length<=200 && follow.length<=2500);
    assert.ok(follow.endsWith('?'));
  }
  assert.notEqual(followupDraft(person,profile),followupDraft({...person,title:'Finance Director'},profile));
});

test('long, incomplete and multi-line values still yield complete, bounded questions',()=>{
  for(const [c,p] of [[{},{}],[{...person,title:'Role not listed'},profile],
    [{...person,name:'📣'.repeat(150),title:'T'.repeat(180),company:'C'.repeat(180)},
      {...profile,name:'N'.repeat(150),focus:'f'.repeat(100),roles:'r'.repeat(200)}]]){
    const note=connectionDraft(c,p),follow=followupDraft(c,p);
    assert.ok(note.length<=200 && follow.length<=2500);
    assert.ok(note.endsWith('?') && follow.endsWith('?'));
    assert.doesNotMatch(note+follow,/undefined|null|Role not listed|\n|\s{2}/i);
  }
});

test('keyword combinations search titles, functions, topics and locations, never private notes',()=>{
  const target={...person,title:'Account Executive',city:'São Diego',focus:'Partner ecosystems',industry:'Biotech',notes:'private'}, other={...person,id:'b'};
  const contacts=[other,target];
  for(const query of [' SALES  Example ','executive sao','Partner biotech','Diego','Kai sales']){
    assert.deepEqual(filterContacts(contacts,{p:{}},query,true),{savedCount:1,visible:[target]});
  }
  assert.deepEqual(filterContacts(contacts,{},'marketing',false).visible,[other]);
  assert.deepEqual(filterContacts(contacts,{},'private',false).visible,[]);
});

test('a repeated employer signal alone never reaches strong even with sector and location bonuses',()=>{
  const c={...person,title:'Finance Director',city:'Irvine',industry:'Technology'};
  const p={...profile,location:'Irvine',industries:'Finance'};
  const base=score(c,p,[job]), both=score(c,p,[job],[{...job,company:'Example Inc.'}]);
  assert.deepEqual(both.priority,base.priority);
  assert.notEqual(both.rank.level,'Strong match');
  assert.equal(score(c,profile,[job],[job]).priority.points,36);
  assert.equal(score(person,profile,[job],[job]).rank.level,'Strong match');
  assert.ok(score(person,profile,[],[job]).priority.reasons.some(r=>r.startsWith('Live match')));
});

test('only known relationships merit a prior connection bonus and private records stay unrated',()=>{
  for(const relationship of ['Found online','Other','Classmate or alumni']){
    const c=contactFrom({name:'Kai',company,relationship},'my-contact-1','2026-12-30T10:00:00Z');
    assert.doesNotMatch(c.relationship,/you know/i);
    assert.equal(score(c,{}).priority.points,0);
    assert.doesNotMatch(checkInDraft(c,profile),/we last spoke|met you|working together/i);
    assert.notEqual(score(c,{},[job],[job]).rank.level,'Strong match');
  }
  const friend=contactFrom({name:'Kai',company,relationship:'Friend or family'},'my-contact-1','2026-12-30T10:00:00Z');
  assert.equal(score(friend,{}).priority.points,30);
  const ratings={roles:{[roleKey(person.title,person.company)]:{scores:{marketing:3}}}};
  assert.equal(aiMatch({...person,imported:true},['marketing'],ratings),null);
  assert.equal(aiMatch(person,['marketing'],ratings).points,14);
});

test('an online lead remains in Priority without inflating the LinkedIn reach map',()=>{
  const online=contactFrom({name:'Ari',company,relationship:'Found online'},'my-contact-1');
  const known=contactFrom({name:'Kai',company,relationship:'Colleague or former colleague'},'my-contact-2');
  const contacts=normalizeContacts([online,known]);
  assert.equal(contacts.length,2);
  assert.deepEqual(connectionRows(contacts).map(p=>p.first),['Kai']);
  assert.equal(filterContacts(contacts,{},'Ari',false).visible.length,1);
});

test('additional career fields find equivalent job titles through explicit role evidence',()=>{
  for(const [focus,title] of [['Sales & partnerships','Account Executive'],['Product management','Head of Product'],
    ['Consulting & strategy','Advisory Consultant'],['Education & teaching','Professor'],['Government & public policy','General Counsel']]){
    const lead=score({...person,title},{focus});
    assert.ok(lead.priority.points>=22,focus);
    assert.equal(lead.priority.reasons.some(r=>r.includes('Networking AI')),false);
  }
});
