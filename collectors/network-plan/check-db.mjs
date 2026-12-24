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
await db.exec(await readFile(new URL('staging.sql',import.meta.url),'utf8'));
const key='a'.repeat(64);
await db.exec(`insert into hydra_ai_pilot.plan_events values ('${key}','{"title":"Career fair","speakers":[]}',current_date+1);
insert into hydra_ai_pilot.plans(key) values ('${key}')`);
async function call(user,action,payload={key},owner=user){
  await db.exec(`set role authenticated; set app.uid='${user}'`);
  try{return (await db.query('select public.network_plan($1,$2,$3) as r',[action,JSON.stringify(payload),owner])).rows[0].r;}
  finally{await db.exec('reset role');}
}
assert.equal((await call(w,'claim')).state,'off');
await db.exec('update hydra_ai_pilot.control set enabled=true');
assert.equal((await call(w,'claim')).state,'off');
await db.exec('update hydra_ai_pilot.plan_gate set enabled=true');
await assert.rejects(call(a,'claim'));
await assert.rejects(call(a,'read',{key},b));
const req={key,focus:'marketing',skill:'general',speaker:-1};
await assert.rejects(call(a,'request',req));
const job=await call(w,'claim');
assert.equal((await call(w,'claim')).state,'idle');
const result={question:'How can I prepare?',note:'Ask the organiser',evidence:'Career fair'};
await call(w,'submit',{ticket:job.ticket,result});
await assert.rejects(call(w,'submit',{ticket:job.ticket,result}));
assert.equal((await call(a,'read')).shared,null);
const approve='update hydra_ai_pilot.plans set approved=true where result is not null';
await db.exec(approve);
await assert.rejects(call(a,'request',{...req,email:'private'}));
await assert.rejects(call(a,'request',{...req,speaker:0}));
for(let i=0;i<2;i++)assert.equal((await call(a,'request',req)).state,'pending');
const task=await call(w,'claim');
assert.deepEqual(Object.keys(task).sort(),['context','event','ticket']);
assert.equal((await call(w,'claim')).state,'idle');
await assert.rejects(call(w,'submit',{ticket:task.ticket,result}));
await call(w,'submit',{ticket:task.ticket,result:{...result,intro:'Hello there',prep:'Plan ahead',follow:'Send thanks'}});
assert.equal((await call(a,'read')).personal,null);
await db.exec(approve);
assert.equal((await call(a,'read')).personal.intro,'Hello there');
assert.equal((await call(b,'read')).personal,null);
assert.equal((await call(a,'delete')).context,null);
await call(a,'request',req);
const stale=await call(w,'claim');
await call(a,'delete');
await assert.rejects(call(w,'fail',{ticket:stale.ticket}));
await db.close();
console.log('Database integration passed');
