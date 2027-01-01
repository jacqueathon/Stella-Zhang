import test from 'node:test';
import assert from 'node:assert/strict';
import {deviceResume, describeResume, accountResumeExists} from '../dist/account/profile-resume.mjs';
import {commitMainResume} from '../dist/account/save-main-resume.mjs';
import {careerSnapshot, exchangeCareer} from '../dist/career-vault.mjs';
import {normalizeStyle, styleQuestions} from '../dist/career-style.mjs';

const id = 'account-a', text = 'Education\nIrvine Valley College\nProjects\nDesigned a library catalogue';
const local = () => ({profile:{id},leads:{},tasks:[],resumeText:''});

test('detect actual main text only, including old browser storage, and respect deletion', async () => {
  const legacy = key => {
    assert.equal(key, 'hydra-stack-demo-v1:account-a');
    return JSON.stringify({...local(),resumeText:text});
  };
  assert.equal((await deviceResume('a', async () => undefined, legacy)).text, text);
  const record = {state:{...local(),resumeText:'  ',profile:{id,resume:'profile description'}},careerVault:{enabled:false}};
  assert.deepEqual(await deviceResume('a', async () => record, legacy), {text:'',paused:true});
  await assert.rejects(deviceResume('b', async () => record, legacy));
  await assert.rejects(deviceResume('a', async () => {throw Error('private browsing');}, legacy));
});

test('account status requires a filtered HEAD count for the owner, errors stay unknown', async () => {
  const client = result => ({from(table) {
    assert.equal(table, 'customer_resume_vault');
    return {
      select(cols,opts){assert.equal(cols,'revision');assert.deepEqual(opts,{head:true,count:'exact'});return this;},
      eq(key,val){assert.equal(key,'owner_id');assert.equal(val,'a');return this;},
      filter(key,op,expr){assert.deepEqual([key,op,expr],['payload->>resumeText','match','[^[:space:]]']);return this;},
      abortSignal(){return result;}
    };
  }});
  for (const count of [0,1]) assert.equal(await accountResumeExists(client({count}), 'a'), Boolean(count));
  for (const result of [{count:null},{count:2},{count:0,error:{}}]) await assert.rejects(accountResumeExists(client(result),'a'));
  assert.match(describeResume(undefined,false,false)[0],/unavailable/);
  assert.match(describeResume(false,undefined,false)[0],/unavailable/);
  assert.match(describeResume(false,false,false)[0],/No saved/);
  assert.match(describeResume(undefined,true,true)[1],/paused/);
});

function fixture() {
  const f = {record:{revision:3,state:local(),careerVault:{enabled:true}}, row:null, reads:0, writes:0};
  f.args = {owner:'a', text, active:()=>true, replace:()=>assert.fail('Unexpected replacement'), deviceOnly:false,
    store:{async checkpoint(key,revision,update) {
      assert.equal(key,id);
      if (update) {
        if (revision !== f.record.revision) throw Error('Concurrent local edit');
        f.record = update(structuredClone(f.record));
        f.record.revision++;
      }
      return structuredClone(f.record);
    }},
    async request({read,expected,payload}) {
      if (read) {f.reads++;return structuredClone(f.row);}
      assert.equal(expected,f.row?.revision ?? 0);
      f.writes++;
      f.row = {revision:expected+1,payload:structuredClone(payload)};
      return {revision:f.row.revision};
    }};
  return f;
}

test('save persists through the next normal sync without re-uploading or changing other fields', async () => {
  const f = fixture();
  const question = styleQuestions[0];
  const style = normalizeStyle({answers:{[question.id]:question.options[0].key}});
  assert.ok(style);
  f.row = {revision:4, payload:careerSnapshot({style,companies:{acme:{resumes:{one:{text:'tailored',savedAt:'today'}}}}})};
  const before = structuredClone(f.row.payload);
  assert.ok(before.packages.acme);
  assert.equal(await commitMainResume(f.args), 'saved');
  assert.deepEqual(f.row.payload, {...before,resumeText:text});
  assert.equal(f.record.state.resumeText, text);
  assert.deepEqual(f.record.careerVault.originalCloud, before);
  assert.deepEqual(f.record.state.tasks, []);
  await exchangeCareer({...f.args,id});
  assert.equal(f.writes, 1);
  assert.equal(f.record.state.resumeText, text);
  assert.deepEqual(f.record.state.style, style);
  assert.deepEqual(f.row.payload, {...before,resumeText:text});
});

test('pausing keeps the save local and a changed sync preference requires a new decision', async () => {
  const f = fixture();
  f.record.careerVault.enabled = false;
  await assert.rejects(commitMainResume(f.args), /setting changed/);
  assert.equal(await commitMainResume({...f.args,deviceOnly:true}), 'device');
  assert.equal(f.record.state.resumeText, text);
  assert.equal(f.record.careerVault.enabled, false);
  assert.equal(f.reads + f.writes, 0);
});

test('replacement needs consent and stale writes never claim a saved copy', async () => {
  const f = fixture();
  f.row = {revision:2,payload:careerSnapshot({resumeText:'old'})};
  assert.equal(await commitMainResume({...f.args,replace:()=>false}), 'cancelled');
  assert.equal(f.writes, 0);
  const stale = async q => {if (q.read) return f.args.request(q);throw Error('revision mismatch');};
  await assert.rejects(commitMainResume({...f.args,request:stale,replace:()=>true}),/revision mismatch/);
  assert.equal(f.record.state.resumeText, '');
  assert.equal(await commitMainResume({...f.args,replace:()=>true}), 'saved');
  assert.equal(f.row.revision, 3);
  assert.equal(f.row.payload.resumeText, text);
});

test('changed accounts, unverified owners and invalid text fail closed', async () => {
  const f = fixture();
  for (const bad of ['', '   ', 'a'.repeat(20001), 'x\0y']) await assert.rejects(commitMainResume({...f.args,text:bad}));
  let active = true;
  await assert.rejects(commitMainResume({...f.args,active:()=>active,request:async () => {active=false;return null;}}));
  f.record.state.profile.id = 'account-b';
  await assert.rejects(commitMainResume(f.args));
  assert.equal(f.record.state.resumeText, '');
  assert.equal(f.writes, 0);
});

test('a concurrent local edit is preserved and clearly reported after a successful account save', async () => {
  const f = fixture();
  const request = async q => {
    if (!q.read) {f.record.revision++; f.record.state.resumeText='other tab';}
    return f.args.request(q);
  };
  assert.equal(await commitMainResume({...f.args,request}), 'account-only');
  assert.equal(f.record.state.resumeText, 'other tab');
  assert.equal(f.row.payload.resumeText, text);
});
