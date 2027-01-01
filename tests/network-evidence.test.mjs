import test from 'node:test';
import assert from 'node:assert/strict';
import {networkEvidence,conversationCue,roleTopics} from '../dist/network-evidence.mjs';
import {topicPicker,contactCue} from '../dist/network-topics.mjs';
import {filterContacts} from '../dist/contacts.mjs';
import {prioritise} from '../dist/priority-directory.mjs';
import {conversationOptions,conversationStep} from '../dist/conversation-step.mjs';
import {filterDiscovery,discoveryCard} from '../dist/network-discovery.mjs';
import {connectionDraft,followupDraft} from '../dist/core.mjs';
import {checkInDraft} from '../dist/own-contacts.mjs';

const today=Date.parse('2027-01-01');
const person={id:'ds',name:'Ari Example',title:'Data Analyst',company:'Acme',lastChecked:'2026-12-28'};
const market={...person,id:'m',name:'Jo Example',title:'Director of Marketing'};
const profile={name:'Sam Example',experience:'Marketing Communications Executive\nBuilt SQL reports for Project Mango',skills:['SQL']};
const topics=networkEvidence(profile);
const rank=(p,people=[person,market],saved=[])=>prioritise(people,p,saved,[],today,{roles:{}});

test('only saved experience and skills supply topics, never raw text, goals or contact details',()=>{
  const privateData={resume:'SQL',resumeText:'Data Analyst',roles:'Marketing',goal:'Finance',degree:'Accounting',
    questionnaire:{answer:'Python'},notes:'Excel',skills:['marketing@example.com','https://example.com/seo'],
    experience:'No SQL experience. Not familiar with Power BI. I want to learn Python.\nNever used Excel.\nTableau 949 555 0100'};
  assert.deepEqual(networkEvidence(privateData),[]);
  assert.deepEqual(networkEvidence({skills:'SQL'}),[]);
  assert.deepEqual(networkEvidence({experience:'NoSQL, MySQLish, excellent communicator'}),[]);
  assert.deepEqual(topics,[{label:'SQL',source:'experience'},{label:'Marketing',source:'experience'}]);
  assert.doesNotMatch(JSON.stringify(topics),/Mango|Sam|Executive/);
  assert.equal(conversationCue(topics,{title:'Volunteer at Marketing Labs',company:'SQL',notes:'SQL'}),null);
  assert.equal(conversationCue([],person,'Data Analyst'),null);
});

test('data work, marketing and operations crossovers need evidence for both subjects',()=>{
  assert.equal(conversationCue(topics,market,person.title).label,'Marketing');
  assert.equal(conversationCue(topics,{title:'Talent Sourcer'},person.title).context,'job');
  const mixed=conversationCue(topics,{title:'Marketing Analytics Manager'});
  assert.match(mixed.question,/campaign/);
  assert.match(mixed.topic,/SQL/);
  assert.match(mixed.reason,/marketing/);
  assert.doesNotMatch(conversationCue(networkEvidence({skills:['SQL']}),{title:'Marketing Analytics Manager'}).question,/campaign/);
  assert.match(conversationCue(networkEvidence({skills:['Excel','Supply chain']}),{title:'Supply Chain Operations'}).question,/delivery/);
  assert.equal(conversationCue(topics,person,'','Marketing'),null);
  assert.deepEqual(roleTopics(topics,'Data Analyst at Marketing Inc'),['SQL']);
});

test('an experience signal changes priorities without double scoring a profile or suppressing stale checks',()=>{
  assert.equal(rank({experience:'Marketing Communications Executive'})[0].id,'m');
  assert.equal(rank({experience:'Created SQL queries'})[0].id,'ds');
  const saved=[{company:'Acme',title:'Editor'}];
  const pick=rank({experience:'SQL'},[person],saved)[0];
  assert.ok(pick.priority.points<45);
  assert.match(pick.priority.reasons.join(' '),/Your experience · SQL/);
  const stale=rank({experience:'SQL'},[{...person,lastChecked:'2020-01-01'}],saved)[0];
  assert.equal(stale.priority.points,Math.floor(pick.priority.points/2));
  const one=rank({skills:['Marketing']},[market])[0];
  assert.equal(one.priority.points,rank({skills:['Marketing'],experience:'Marketing Executive'},[market])[0].priority.points);
  assert.equal(person.priority,undefined);
  assert.equal(rank({})[0].priority.cue,undefined);
});

test('topic filters intersect search and bookmarks, empty profiles have no topic controls',()=>{
  const list=rank(profile);
  assert.match(topicPicker(list,'SQL'),/data-topic="SQL"\s+aria-pressed="true"/);
  assert.equal(topicPicker(rank({}),''),'');
  assert.deepEqual(filterContacts(list,{m:{}},'ari',true,'SQL').visible,[]);
  assert.deepEqual(filterContacts(list,{ds:{}},'analyst',true,'SQL').visible.map(p=>p.id),['ds']);
  assert.equal(list.length,2);
});

test('private examples are not reproduced in notes or action attributes',()=>{
  const cue=conversationCue(topics,person);
  const other={...person,name:'Test <button> " onclick="x',company:'x'.repeat(180)};
  const html=contactCue(cue,other);
  assert.match(html,/Plan a follow-up/);
  assert.doesNotMatch(html,/<button> |" onclick="|Mango/);
  for(const draft of [connectionDraft(other,profile,cue),checkInDraft({...person,met:'Met at an event'},profile,cue)]){
    assert.ok(draft.length<=200);
    assert.match(draft,/SQL/);
    assert.doesNotMatch(draft,/Mango/);
  }
  assert.match(followupDraft(person,profile,cue),/SQL/);
});

test('job follow-up uses role evidence, retains recruiter questions and protects imported names',()=>{
  const job={title:'Data Analyst',company:'Acme'};
  const imported={...person,imported:true,id:''};
  const recruiter={...person,title:'Recruiter'};
  assert.match(conversationOptions(job,profile,[imported])[0].question,/SQL/);
  assert.doesNotMatch(conversationOptions(job,profile,[recruiter])[0].question,/SQL/);
  const html=conversationStep(job,profile,[imported]);
  assert.match(html,/data-person=""/);
  assert.match(html,/data-question="[^"]*SQL/);
  assert.doesNotMatch(html,/Mango|keywords=[^"]*SQL/);
  assert.match(conversationStep(job,profile,[]),/No contact confirmed[\s\S]*SQL/);
});

test('discovery preserves the historical source and can filter by related topics',()=>{
  const historical={...person,day:'2025-01-01',source:'https://example.com/event',topic:'Example',past:true,functions:['Data & analytics'],cue:conversationCue(topics,person)};
  const other={...historical,cue:null,profile:'https://www.linkedin.com/in/example/'};
  assert.deepEqual(filterDiscovery([historical,other],{related:true,source:'archive'}),[historical]);
  assert.deepEqual(filterDiscovery([historical,other],{related:true,direct:true}),[]);
  const html=discoveryCard(historical);
  assert.match(html,/Role at event/);
  assert.match(html,/Ask about SQL/);
  assert.doesNotMatch(html,/Mango|keywords=[^"]*SQL/);
});
