import test from 'node:test';
import assert from 'node:assert/strict';
import {readWorkspace, matchingColumns, basicWorkspace} from '../dist/account/workspace-store.mjs';
import {preferenceColumns} from '../dist/account/profile.mjs';

const missing = name => ({status: 400, error: {code: '42703', message: `column customer_workspaces.${name} does not exist`}});
function service(responses) {
  const calls = [];
  return {calls, table: () => ({select(fields) {
    const call = {fields}; calls.push(call);
    return {eq(column, value) {
      Object.assign(call, {column, value});
      return {maybeSingle: async () => responses.shift()};
    }};
  }})};
}

test('pre-migration reads recover saved and empty workspaces with the same owner filter', async () => {
  for (const column of matchingColumns) for (const data of [null, {display_name: 'Synthetic', career_goal: 'Research', next_step: '', revision: 'r1'}]) {
    const db = service([missing(column), {status: 200, data, error: null}]);
    const result = await readWorkspace(db.table, 'owner-a');
    assert.equal(result.data, data);
    assert.equal(result.matchingAvailable, false);
    assert.equal(db.calls.length, 2);
    assert.equal(db.calls[1].fields, 'display_name,career_goal,next_step,revision');
    for (const call of db.calls) assert.deepEqual([call.column, call.value], ['owner_id', 'owner-a']);
  }
});

test('migrated database retains matching data without a fallback', async () => {
  const data = {career_focus: 'Data & analytics', skills: 'SQL', revision: 'r2'};
  const db = service([{data, error: null, status: 200}]);
  const result = await readWorkspace(db.table, 'owner-a');
  assert.equal(result.data, data);
  assert.equal(result.matchingAvailable, true);
  assert.equal(result.expanded,true);
  assert.equal(db.calls.length, 1);
});

test('missing detailed columns retain existing matching fields without changing owners',async()=>{
  for(const column of preferenceColumns) {
    const data={career_focus:'Data & analytics',skills:'Python',revision:'r1'};
    const db=service([missing(column),{data,status:200,error:null}]);
    const result=await readWorkspace(db.table,'owner-a');
    assert.equal(result.expanded,false);
    assert.equal(result.matchingAvailable,true);
    assert.equal(result.data,data);
    assert.equal(db.calls[1].value,'owner-a');
    assert.ok(!db.calls[1].fields.includes(column));
  }
});

test('auth, permissions, unrelated columns and stale reads never trigger a fallback', async () => {
  for (const response of [{status: 401, error: {code: 'PGRST301'}},
    {status: 403, error: {code: '42501'}}, missing('display_name'),
    {status: 503, error: {message: 'Unavailable'}}]) {
    const db = service([response]);
    const result = await readWorkspace(db.table, 'owner-a');
    assert.equal(result.error, response.error);
    assert.equal(db.calls.length, 1);
  }
  const db = service([missing('skills')]);
  await readWorkspace(db.table, 'owner-a', () => false);
  assert.equal(db.calls.length, 1);
});

test('fallback failures remain failures and do not authorize an empty insert', async () => {
  const failure = {status: 401, error: {code: 'PGRST301'}};
  const db = service([missing('skills'), failure]);
  const result = await readWorkspace(db.table, 'owner-a');
  assert.equal(result.status, 401);
  assert.equal(result.error, failure.error);
  assert.equal(result.data, undefined);
});

test('legacy saves only include writable basic fields, never matching or ownership values', () => {
  assert.deepEqual(basicWorkspace({display_name: 'Synthetic', career_goal: 'Research', next_step: '',
    skills: 'SQL', career_focus: 'Data & analytics', owner_id: 'other', revision: 'old'}),
  {display_name: 'Synthetic', career_goal: 'Research', next_step: ''});
});
