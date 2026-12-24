import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec('create role anon;create role authenticated;create role supabase_read_only_user bypassrls;');
for(const file of ['../network-lab/fixture.sql','../network-lab/development.sql','development.sql'])
  await db.exec(await readFile(new URL(file,import.meta.url),'utf8'));
const token='a'.repeat(64);
const beat=async (stage='idle',secret=token)=>(await db.query(
  "select public.lab_worker_v2($1,$2,'bundled') r",[secret,stage])).rows[0].r;
assert.equal((await beat()).state,'locked');
await db.exec("update network_lab.uploader set enabled=true,expires=now()+interval '1 hour',fingerprint=encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex'); set role anon");
assert.equal((await beat()).state,'paused');
await assert.rejects(db.exec('update network_lab.worker_policy set enabled=true'));
await db.exec('reset role; update network_lab.worker_policy set enabled=true; set role anon');
assert.equal((await beat('idle','b'.repeat(64))).state,'locked');
await assert.rejects(beat('raw diagnostic text'));
assert.deepEqual(await beat(),{state:'ready',revision:null,digest:null,challenger:'adaptive'});
await assert.rejects(db.exec('select * from network_lab.worker_events'));
await db.exec("reset role;update network_lab.uploader set expires=now()-interval '1 min'");
assert.equal((await beat()).state,'locked');
assert.equal((await db.query('select stale from network_lab.worker_health')).rows[0].stale,false);
assert.equal((await db.query('select count(*) n from network_lab.worker_events')).rows[0].n,1);
await db.close();
console.log('Offline V2 gateway checks passed');
