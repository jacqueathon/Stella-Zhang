import test from 'node:test';
import assert from 'node:assert/strict';
import {navigation, welcome, readFit, detailsDisclosure} from '../dist/hissy/workspace.mjs';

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

for(const id of ['main','h-archive-details']){
  test('Job details on '+id+' start collapsed and can close after a shortcut',()=>{
    const classes=new Set();
    const scope={id,classList:{
      toggle:(name,on)=>on?classes.add(name):classes.delete(name),
      contains:name=>classes.has(name)
    }};
    const button=()=>({setAttribute(name,value){this[name]=value;}});
    const footer=button(),shortcut=button();
    footer.focus=()=>{footer.focused=true;};
    footer.scrollIntoView=()=>{footer.scrolled=true;};
    const details=detailsDisclosure(scope,footer,shortcut);
    function check(expanded){
      assert.equal(classes.has('h-visible'),expanded);
      for(const entry of [footer,shortcut]){
        assert.equal(entry['aria-controls'],id);
        assert.equal(entry['aria-expanded'],String(expanded));
        assert.equal(entry.textContent.startsWith('Hide'),expanded);
      }
    }
    check(false);
    details.toggle();
    check(true);
    assert.ok(footer.focused&&footer.scrolled);
    details.toggle();
    check(false);
    details.expand();
    details.expand();
    check(true);
    details.toggle();
    check(false);
  });
}
