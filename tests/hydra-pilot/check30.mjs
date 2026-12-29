// Isolated @electric-sql/pglite 0.6.4, synthetic employers, no external database.
// node check30.mjs path/to/v24.sql path/to/v25.sql path/to/v26.sql path/to/v30.sql
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const files = process.argv.slice(2)
assert.equal(files.length, 4, 'Supply the V2.4, V2.5, V2.6 and V3.0 migrations in order')
const read = file => readFileSync(file, 'utf8')
const db = new PGlite()
const run = sql => db.exec(sql)
const query = async sql => (await db.query(sql)).rows
const one = 'company_id=(select id from roster where n=1)'
const call = 'select public.hydra_pilot_briefs_v30() as brief'
const user = { sub: 'ffffffff-ffff-4fff-8fff-000000000001', role: 'authenticated', is_anonymous: false }
async function scenario(sql, test) {
  await run('savepoint test_case')
  try {
    await run(sql)
    return await test()
  } finally {
    await run('rollback to savepoint test_case; release savepoint test_case')
  }
}
const briefs = (claims = user) => scenario(
  "set local role authenticated; set local request.jwt.claims='" + JSON.stringify(claims) + "'",
  async () => (await query(call)).map(r => r.brief).sort((a,b) => a.employer.localeCompare(b.employer))
)
const deny = (role, sql) => scenario('set local role ' + role,
  () => assert.rejects(query(sql), {code:'42501'}, role + ' was not denied ' + sql))

function compose({employer, hiring_at, departments, openings, n, facts}) {
  const url = 'https://test' + n + '.example'
  // Two statements may cite the same document. The third, unselected source stays private.
  const updates = facts.map(f => ({title:'Release ' + f.date, date:f.date, fact:f.fact, url:f.url}))
  updates.push({...updates[0], title:'Schedule', fact:'The test programme is scheduled for next year.'})
  const bars = ['Q2 25','Q3 25','Q4 25','Q1 26','Q2 26','Q3 26'].map((quarter,i) => ({
    quarter, value:9+i, label:String(9+i)+(n===1&&i===2?'*':''), url:url + '/filing/' + i
  }))
  return {
    employer, as_of:hiring_at, departments, openings,
    lead:'The company revised its product schedule.', facts:updates,
    chart:n<=5 ? { unit:'US$ millions', yoy:'+40%', bars, extra:n===1 ? url + '/appendix' : null } : null,
    reading:'The announcements do not explain the reason for each vacancy.',
    hypotheses:[
      {title:'A launch', body:'The business could need support for product testing.'},
      {title:'Staff turnover', body:'It could be replacing people who have moved teams.'}
    ],
    work:'Someone on this team might track product defects.',
    question:'Which line would I work on?'
  }
}

const change = (table, edit) => 'update hydra_intel.' + table + ' set ' + edit + ' where ' + one
const timeline = edit => change('timelines_v23', edit)
const review = edit => change('pilot_review_v25', edit)
const held = {
  'withdrawn release':'delete from hydra_intel.edition_v30 where ' + one,
  'revision mismatch':change('edition_v30', "revision=md5('outdated')"),
  'replaced employer':"update public.companies set name='Changed company' where id=(select id from roster where n=1)",
  'newer review':review("checked_at=now()+interval '1 second'"),
  'different source selection':review("urls=array['https://test1.example/release/1']"),
  'changed interpretation':review("context='The product schedule has changed.'"),
  'changed question':review("question='Which office would I work in?'"),
  'changed evidence':"update hydra_intel.evidence_v24 set fact='The planned release was delayed again.' where url like '%/1' and " + one,
  'stale timeline':timeline("built_at=now()-interval '37 hours'"),
  'future jobs':timeline("draft=draft||jsonb_build_object('hiring_at',now()+interval '1 minute')"),
  'stale jobs':timeline("draft=draft||jsonb_build_object('hiring_at',now()-interval '37 hours')"),
  'outdated packet':change('packets_v21', "assembled=now()-interval '1 minute'"),
  'unmatched financial snapshot':change('financial_v22', "snapshot=now()-interval '1 minute'"),
  'non-pilot':timeline(`draft=draft||'{"pilot":false}'`),
  'miscounted openings':timeline(`draft=draft||'{"openings":13}'`),
  'malformed counts':timeline(`draft=draft||'{"openings":{"notes":"PRIVATE_COUNT"}}'`),
  'unknown group':timeline(`draft=draft||'{"departments":{"PRIVATE_GROUP":12}}'`),
  'negative count':timeline(`draft=draft||'{"departments":{"sales":13,"unknown":-1}}'`)
}

try {
  await run('begin')
  await run(read(new URL('fixture.sql', import.meta.url)))
  for (const file of files.slice(0,2)) await run(read(file))
  await run(read(new URL('reviews.sql', import.meta.url)))
  for (const file of files.slice(2)) await run(read(file))
  const rows = await query(`select n, b.employer, draft->>'hiring_at' hiring_at, draft->'departments' departments,
    draft->'openings' openings, draft#>'{pilot_review,facts}' facts, draft#>>'{pilot_review,checked_at}' checked_at
    from hydra_intel.briefs_v25 b join roster r on b.company_id=r.id
    where draft#>'{pilot_review,current}'='true' order by n`)
  assert.equal(rows.length, 10)
  const batch = rows.map(compose)
  assert.deepEqual(await briefs(), [], 'a review alone may not release an edition')
  assert.equal((await query(`select relrowsecurity from pg_class where oid='hydra_intel.edition_v30'::regclass`))[0].relrowsecurity,true)
  assert.deepEqual(await query(`select proname,prosecdef from pg_proc where oid in
    ('public.hydra_pilot_briefs_v30()'::regprocedure,'hydra_intel.read_pilot_v30()'::regprocedure) order by proname`),
    [{proname:'hydra_pilot_briefs_v30',prosecdef:false},{proname:'read_pilot_v30',prosecdef:true}])
  for (const role of ['anon','authenticated','service_role']) {
    if (role!=='authenticated') await deny(role,call)
    await deny(role,'select hydra_intel.read_pilot_v30()')
    await deny(role,'select * from hydra_intel.edition_v30')
    const access = await query(`select has_table_privilege('${role}', 'hydra_intel.edition_v30',
      'select, insert, update, delete, truncate, references, trigger') as granted`)
    assert.equal(access[0].granted, false)
  }

  const template = read(new URL('../../ops/hydra-evidence/release30.sql', import.meta.url))
  const release = (items = batch, at = rows[0].checked_at) =>
    template.replace('APPROVED_CHECKED_AT', at).replace('APPROVED_JSON', () => JSON.stringify(items))
  const reject = sql => scenario('select 1', () => assert.rejects(run(sql), {code:/^(P0001|23505|23514)$/}))
  await reject(release(batch,'2001-01-01T00:00Z'))
  await reject(release(batch.slice(1)))
  await reject(release([...batch.slice(1),batch[1]]))
  for (const select of [e=>e, e=>e.facts[0], e=>e.chart, e=>e.chart.bars[0], e=>e.hypotheses[0]]) {
    const tainted = structuredClone(batch)
    select(tainted[0]).notes = 'PRIVATE_NOTES'
    await reject(release(tainted))
  }
  for (const change of [
    e => { e.as_of='2001-01-01T00:00Z' },
    e => { e.openings++ },
    e => { e.departments.sales++ },
    e => { e.facts[1].url='https://test1.example/unselected' },
    e => { e.facts[2].url='http://test1.example/insecure' },
    e => { e.chart.bars.pop() },
    e => { e.hypotheses.pop() }
  ]) {
    const mismatched = structuredClone(batch)
    change(mismatched[0])
    await reject(release(mismatched))
  }
  await scenario('delete from hydra_intel.pilot_review_v25 where ' + one, () => reject(release()))
  assert.deepEqual(await briefs(), [])
  await run(release())
  await reject(release())
  assert.deepEqual(await briefs({}), [], 'missing identity')
  assert.deepEqual(await briefs({...user,is_anonymous:true}), [], 'anonymous account')
  assert.deepEqual(await scenario(`set local role authenticated; set local request.jwt.claims='${JSON.stringify(user)}'`,
    () => query('select public.hydra_pilot_briefs_v26() as legacy')), [], 'no legacy release')
  const published = await briefs()
  assert.equal(published.length, 10)
  for (const [i,{employer,hiring_at,departments,openings}] of rows.entries()) {
    const {departments:oldGroups,openings:oldCount,...edition} = batch[i]
    assert.deepEqual(published.find(b=>b.employer===employer), {employer,hiring_at,departments,openings,edition})
  }
  assert.doesNotMatch(JSON.stringify(published), /PRIVATE_|"review"|"checked_at"|"timeline"|"pilot_review"/)
  const others = published.filter(b=>b.employer!==rows[0].employer)
  for (const [label,sql] of Object.entries(held)) {
    await scenario(sql,async () => assert.deepEqual(await briefs(),others,label + ' must suppress only the affected employer'))
  }
  await scenario(timeline(`draft=draft||'{"openings":13,"departments":{"engineering":9,"sales":3,"unknown":1}}'`), async () => {
    const refreshed = await briefs()
    assert.equal(refreshed.length, 10)
    const first = refreshed.find(b=>b.employer===rows[0].employer)
    assert.equal(first.openings, 13)
    assert.equal(first.departments.engineering, 9)
    assert.deepEqual(first.edition,published.find(b=>b.employer===rows[0].employer).edition,'approved copy must stay fixed')
  })
  console.log('Passed V3 access, atomic release, ten synthetic briefs, rolling counts and',Object.keys(held).length,'isolated suppression cases')
} finally {
  await db.close()
}
