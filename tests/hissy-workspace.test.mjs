import test from 'node:test';
import assert from 'node:assert/strict';
import {navigation, welcome, readFit} from '../dist/hissy/workspace.mjs';

const job={title:'Marketing Data Analyst',company:'Example',tags:['SQL','Campaigns','SQL']};
const profile={name:'<Alex>',skills:['sql']};

test('The archive compares unique tags using the saved profile',()=>{
  const fit=readFit({...job,archive:true},profile);
  assert.deepEqual(fit.matched,['SQL']);
  assert.deepEqual(fit.missing,['Campaigns']);
  assert.equal(fit.total,2);
});

test('Live roles use only the skills released by the job controller',()=>{
  const held=readFit(job,profile,{skills:[],other:[],description:'SQL and campaigns'});
  assert.equal(held.total,0);
  const reviewed=readFit(job,profile,{skills:['Tableau','Tableau'],other:['Excel']});
  assert.deepEqual(reviewed.matched,['Tableau']);
  assert.deepEqual(reviewed.missing,['Excel']);
  assert.equal(readFit(job,profile).total,0);
});

test('The workspace highlights just the active page and opens the feed from Jobs',()=>{
  const nav=navigation('jobs',()=>'<svg></svg>');
  assert.equal(nav.match(/aria-current/g).length,1);
  assert.match(nav,/data-view="jobs" data-tab="feed" aria-current="page"/);
  for(const view of ['home','network','tasks','progress'])assert.ok(nav.includes('data-view="'+view+'"'));
});

test('Home renders profile names as text and provides a job search',()=>{
  const home=welcome(profile,true,1);
  assert.ok(home.includes('&lt;Alex&gt;'));
  assert.ok(!home.includes('<Alex>'));
  assert.match(home,/1 open task ·/);
  assert.match(home,/data-hs-search/);
});
