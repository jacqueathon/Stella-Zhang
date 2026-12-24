import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardHistory,routeForHistory} from '../dist/dashboard-history.mjs';

function fixture(){
  const entries=[null];let at=0;
  return {entries, get state(){return entries[at];},replaceState(state){entries[at]=state;},pushState(state){entries.splice(++at,Infinity,state);},back(){return entries[--at];}};
}
test('dashboard navigation records home, section, then dossier; back restores the previous screens',()=>{
  const history=fixture(),route=dashboardHistory(history,'test-session');
  route.write({view:'home'},true);
  route.write({view:'network',networkTab:'events'});
  route.write({view:'network',networkTab:'events',dossierId:'event-1'});
  assert.equal(route.read(history.back()).dossierId,null);
  assert.equal(route.read(history.back()).view,'home');
  assert.equal(history.entries.length,3);
});
test('duplicates are not added, and closing replaces dossier state',()=>{
  const history=fixture(),route=dashboardHistory(history,'test-session');
  route.write({view:'network',networkTab:'events'},true);
  route.write({view:'network',networkTab:'events'});
  route.write({view:'network',networkTab:'events',dossierId:'event-1'});
  route.write({view:'network',networkTab:'events'},true);
  assert.equal(history.entries.length,2);
  assert.equal(route.read(history.state).dossierId,null);
});
test('new mount never restores another session or unrecognised route',()=>{
  const history=fixture(),route=dashboardHistory(history,'old');
  route.write({view:'network',networkTab:'events',dossierId:'private-event',answers:{q1:'a'},access_token:'no'},true);
  assert.equal(dashboardHistory(history,'new').read(history.state),null);
  assert.equal(route.read(null),null);
  assert.equal(routeForHistory({view:'settings'}),null);
  assert.deepEqual(Object.keys(history.state.route),['view','jobTab','networkTab','dossierId']);
});
