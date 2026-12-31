import test from 'node:test';
import assert from 'node:assert/strict';
import {rankEmployers,bookmarkEmployer} from '../dist/company-insights.mjs';
import {readProgress} from '../dist/workspace-backup.mjs';
import {reconcile} from '../dist/progress-sync.mjs';

const names=['First','Acme','Studio','Third','Other'];
const history={
  acme:{1:{1:{archive:{count:4}}}},
  studio:{9:{2:{board:{count:2}}}},
  third:{1:{2:{board:{count:1}}}}
};
const profile={goal:'Data analyst',skills:['SQL']};
const context={profile,history};
const top=options=>rankEmployers(names,options).recommended.map(x=>x.name);

test('recommendations use evidence for the current profile and update when it changes',()=>{
  assert.deepEqual(top(context),['Acme','Third']);
  assert.deepEqual(top({history,profile:{roles:'Product designer'}}),['Studio']);
  assert.deepEqual(top({history,profile:{skills:['SQL']}}),['Acme','Third']);
  assert.deepEqual(top({history,profile:{experience:'Financial analyst'}}),[]);
  assert.deepEqual(top({history,profile:{experience:'Data scientist'}}),['Acme','Third']);
  assert.match(rankEmployers(names,context).recommended[0].reason,/past/i);
});
test('no evidence preserves the server choice, including when a saved name is not eligible',()=>{
  for(const options of [{},{history},{profile},{saved:['Not here']},{history,profile:{focus:'Career exploration'}}]){
    assert.deepEqual(rankEmployers(names,options),{saved:[],recommended:[],selected:'First'});
  }
});
test('bookmarks take precedence, saved roles stay distinct, and only exact available names qualify',()=>{
  const options={...context,saved:['Studio','Acme','Studio','not here'],jobs:[{company:'Other'},{company:'Studio Inc.'}]};
  const result=rankEmployers(names,options);
  assert.deepEqual(result.saved,['Studio','Acme']);
  assert.equal(result.selected,'Studio');
  assert.deepEqual(result.recommended.map(x=>x.name),['Other','Third']);
  assert.match(result.recommended[0].reason,/saved/i);
  assert.deepEqual(top({jobs:[{company:'ACME'}]}),[]);
});
test('live ordering includes the résumé-aware shortlist without exporting its inputs',()=>{
  const rows=['Acme','Other','Third','Studio'].map(company=>({job:{company,title:'Account manager'},reasons:[]}));
  assert.deepEqual(top({matches:rows}),['Acme','Other','Third']);
  assert.deepEqual(top({matches:rows.toReversed()}),['Studio','Third','Other']);
  rows[1].reasons=['Preferred area listed','Skills mentioned: SQL'];
  const {recommended}=rankEmployers(names,{...context,matches:rows});
  assert.equal(recommended[0].name,'Acme');
  assert.match(recommended[1].reason,/SQL/);
  assert.deepEqual(top({...context,matches:rows.toReversed()}),['Studio','Third','Other']);
});
test('bookmarks sync as company leads and a stale removal cannot erase work',()=>{
  const state={leads:{},tasks:[],contacts:[],customEvents:[],meetings:[],drafts:{}};
  const baseline=structuredClone(state);
  assert.ok(bookmarkEmployer(state,'Acme',true));
  const otherDevice=reconcile(baseline,baseline,readProgress(state));
  assert.deepEqual(otherDevice,state);
  const lead=otherDevice.leads['company:Acme'];
  assert.equal(lead.type,'company');
  assert.equal(bookmarkEmployer(otherDevice,'Acme',false,'old'),false);
  lead.notes='Important';
  assert.equal(bookmarkEmployer(otherDevice,'Acme',false,lead.savedAt),false);
  assert.equal(lead.notes,'Important');
  delete lead.notes;
  otherDevice.tasks.push({sourceLeadId:'company:Acme'});
  assert.equal(bookmarkEmployer(otherDevice,'Acme',false,lead.savedAt),false);
  otherDevice.tasks=[];
  assert.ok(bookmarkEmployer(otherDevice,'Acme',false,lead.savedAt));
  assert.deepEqual(reconcile(state,otherDevice,state),baseline);
});
