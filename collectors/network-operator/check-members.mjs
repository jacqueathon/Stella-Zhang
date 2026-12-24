// Optional local integration check with @electric-sql/pglite. No external database.
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const db=new PGlite();
const [a,b,w]=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('${a}'),('${b}'),('${w}');
create function auth.uid() returns uuid language sql as 'select current_setting(''app.uid'')::uuid';
create schema hydra_ai_pilot;
create table hydra_ai_pilot.control(enabled boolean);
insert into hydra_ai_pilot.control values(false);
create table hydra_ai_pilot.nodes(owner_id uuid,enabled boolean,name text,kinds text[]);
insert into hydra_ai_pilot.nodes values ('${w}',true,'jordan','{event}');`);
await db.exec(await readFile(new URL('../../supabase/migrations/20261224221214_network_plan_and_locked_jordan_trial.sql',import.meta.url),'utf8'));
const key='a'.repeat(64);
await db.exec(`insert into hydra_ai_pilot.plan_events values ('${key}','{"title":"Career fair","speakers":[]}',current_date+1);
insert into hydra_ai_pilot.plans(key) values ('${key}')`);
await db.exec('create schema cron; create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;');
await db.exec(await readFile(new URL('../../supabase/migrations/20261224234000_network_member_opt_in.sql',import.meta.url),'utf8'));
const token='d'.repeat(64);
async function call(user,action,payload={key},owner=user) {
  await db.exec(`set role authenticated; set app.uid='${user}'`);
  try{return (await db.query('select public.member_network_plan($1,$2,$3) r',[action,JSON.stringify(payload),owner])).rows[0].r;}
  finally{await db.exec('reset role');}
}
async function worker(action,payload={},secret=token){
 await db.exec('set role anon');
 try{return (await db.query('select public.member_network_work($1,$2,$3) r',[secret,action,JSON.stringify(payload)])).rows[0].r;}
 finally{await db.exec('reset role');}
}
const prefs={focus:'marketing',skill:'data',speaker:-1},req={key,...prefs,consent:'jordan-v1'};
assert.equal((await call(a,'read')).state,'off');
await db.exec(`update network_pilot.device set fingerprint=encode(sha256(convert_to('${token}','UTF8')),'hex'),expires='infinity',enabled=true`);
assert.equal((await worker('claim')).state,'locked');
await db.exec('update network_pilot.member_gate set enabled=true');
assert.equal((await worker('claim',{},'e'.repeat(64))).state,'locked');
assert.equal((await call(a,'read')).state,'available');
await assert.rejects(call(a,'request',req,b));
for (const bad of [{key,...prefs},{...req,email:'private'},{...req,skill:'my name'},{...req,speaker:1},{...req,consent:false}])
 await assert.rejects(call(a,'request',bad));
assert.equal((await worker('claim')).state,'idle');
assert.equal((await call(a,'request',req)).state,'pending');
assert.equal((await call(b,'delete')).state,'available');
const first=await worker('claim');
assert.deepEqual(Object.keys(first).sort(),['context','event','ticket']);
assert.deepEqual(first.context,prefs);
assert.equal((await worker('claim')).state,'busy');
await call(a,'delete');
assert.equal((await worker('submit',first)).state,'cancelled');
await call(a,'request',req);
const {ticket}=await worker('claim');
const result={note:'You can prepare for a career fair.',intro:'I enjoy data.',question:'How can data inform career plans?',evidence:'Career fair',prep:'Prepare a question.',follow:'Ask the organiser.'};
await assert.rejects(worker('submit',{ticket,result}));
await assert.rejects(worker('submit',{ticket,result:{...result,evidence:'Invented'},reviewed:true}));
assert.equal((await worker('submit',{ticket,result,reviewed:true})).state,'recorded');
assert.equal((await worker('submit',{ticket,result,reviewed:true})).state,'cancelled');
assert.equal((await call(a,'read')).personal.note,result.note);
assert.equal((await call(b,'read')).personal,null);
await db.exec('update network_pilot.member_gate set enabled=false');
await call(a,'delete');
await db.exec('update network_pilot.member_gate set enabled=true');
assert.equal((await call(a,'read')).context,null);
await call(a,'request',req);
const last=await worker('claim');
await db.exec("update network_pilot.member_requests set expires_at=now()-interval '1 minute'");
assert.equal((await worker('submit',{ticket:last.ticket,result,reviewed:true})).state,'cancelled');
assert.equal((await call(a,'read')).state,'available');
assert.equal((await db.query('select enabled from hydra_ai_pilot.control')).rows[0].enabled,false);
for(const role of ['anon','authenticated']){
 await db.exec('set role '+role);
 await assert.rejects(db.exec('select * from network_pilot.member_requests'));
 await db.exec('reset role');
}
await db.close();
console.log('Member consent, isolation, review, expiry and cancellation checks passed');
