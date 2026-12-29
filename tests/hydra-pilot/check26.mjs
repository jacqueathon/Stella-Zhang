// Run in an isolated Node environment with @electric-sql/pglite 0.6.4.
// node check26.mjs path/to/v24.sql path/to/v25.sql path/to/v26.sql
// No database URL or real employer, account or review data is used.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const files = process.argv.slice(2)
assert.equal(files.length, 3, 'Supply V2.4, V2.5 and V2.6 migration paths in order')
const read = file => readFileSync(file, 'utf8')
const db = new PGlite()
const run = sql => db.exec(sql)
const query = async sql => (await db.query(sql)).rows
const rpc = 'public.hydra_pilot_briefs_v26()'
const call = 'select ' + rpc + ' as brief'
const one = 'company_id=(select id from roster where n=1)'
const claims = JSON.stringify({ sub: 'ffffffff-ffff-4fff-8fff-000000000001', role: 'authenticated', is_anonymous: false })
const profile = 'Test employer 1'
const scenario = async (sql, test) => {
  await run('savepoint test_case')
  try {
    await run(sql)
    await test()
  } finally {
    await run('rollback to savepoint test_case; release savepoint test_case')
  }
}
const readBriefs = async (token = claims) => {
  let briefs
  await scenario("set local role authenticated; set local request.jwt.claims = '" + token + "'", async () => {
    briefs = (await query(call)).map(r => r.brief).sort((a,b) => a.employer.localeCompare(b.employer))
  })
  return briefs
}
async function deny(role, sql) {
  await scenario('set local role ' + role, async () => {
    await assert.rejects(query(sql), { code: '42501' }, role + ' must be denied ' + sql)
  })
}
const mutateTimeline = edit => 'update hydra_intel.timelines_v23 set ' + edit + ' where ' + one
const mutateReview = edit => 'update hydra_intel.pilot_review_v25 set ' + edit + ' where ' + one
const mutateCompany = edit => 'update public.companies set ' + edit + ' where id=(select id from roster where n=1)'
const mutateRelease = edit => 'update hydra_intel.pilot_release_v26 set ' + edit + ' where ' + one
const rereview = edit => [
  mutateTimeline(edit),
  mutateReview('revision=(select revision from hydra_intel.review_input_v25 where ' + one + ')'),
  mutateRelease('revision=(select revision from hydra_intel.pilot_review_v25 where ' + one + ')')
].join(';')
const held = {
  'withdrawn release': 'delete from hydra_intel.pilot_release_v26 where ' + one,
  'release identity mismatch': mutateRelease("employer='Other employer'"),
  'release revision mismatch': mutateRelease("revision=md5('outdated')"),
  'missing alternative': rereview(`draft=draft||'{"alternative":null}'`),
  'missing hypothesis': rereview(`draft=draft||'{"hypothesis":null}'`),
  'blank hypothesis': rereview(`draft=draft||'{"hypothesis":"   "}'`),
  'miscounted openings': mutateTimeline(`draft=draft||'{"openings":13}'`),
  'negative openings': mutateTimeline(`draft=draft||'{"openings":-1}'`),
  'oversized count': mutateTimeline(`draft=draft||'{"openings":9999999999999999999}'`),
  'negative department': mutateTimeline(`draft=draft||'{"departments":{"sales":13,"unknown":-1}}'`),
  'array instead of departments': mutateTimeline(`draft=draft||'{"departments":[{"sales":12}]}'`),
  'old timeline': mutateTimeline("built_at=now()-interval '37 hours'"),
  'future timeline': mutateTimeline("built_at=now()+interval '1 minute'"),
  'old job snapshot': mutateTimeline("draft=draft||jsonb_build_object('hiring_at',now()-interval '37 hours')"),
  'unmatched financial snapshot': "update hydra_intel.financial_v22 set snapshot=now()-interval '1 minute' where " + one,
  'outdated packet': "update hydra_intel.packets_v21 set assembled=now()-interval '1 minute' where " + one,
  'non-pilot': mutateTimeline(`draft=draft||'{"pilot":false}'`),
  'draft identity mismatch': mutateTimeline(`draft=draft||'{"employer":"Test employer 2"}'`),
  'renamed company': mutateCompany("name='Other employer'"),
  'replaced company': mutateCompany("id=md5('other company')::uuid"),
  'different domain': mutateCompany("website='other.example'"),
  'review identity mismatch': mutateReview("employer='Test employer 2'"),
  'lost review': 'delete from hydra_intel.pilot_review_v25 where ' + one,
  'changed selected fact': "update hydra_intel.evidence_v24 set fact='The seasonal schedule changed again.' where url like '%/2' and " + one,
  'lost selected fact': "delete from hydra_intel.evidence_v24 where url like '%/1' and " + one,
  'changed interpretation': mutateTimeline(`draft=draft||'{"hypothesis":"A different explanation."}'`),
  'changed question': mutateReview("question='What changed after publication?'"),
  'changed caveat': mutateReview("context='Editorial wording has changed.'"),
  'different selection': mutateReview("urls=array['https://test1.example/release/3']"),
  'newer review': mutateReview("checked_at=now()+interval '1 second'"),
}
try {
  await run('begin')
  await run(read(new URL('fixture.sql', import.meta.url)))
  for (const file of files.slice(0,2)) await run(read(file))
  await run(read(new URL('reviews.sql', import.meta.url)))
  assert.deepEqual(await query(`select count(*) total,count(*) filter (where draft#>'{pilot_review,current}'='true') reviewed from hydra_intel.briefs_v25`),
    [{total:96,reviewed:10}])
  await run(read(files[2]))
  assert.deepEqual(await query(`select p.proname as name, p.prosecdef as definer from pg_proc p
    where p.oid in ('public.hydra_pilot_briefs_v26()'::regprocedure,'hydra_intel.read_pilot_v26()'::regprocedure)
    order by p.proname`), [
      {name:'hydra_pilot_briefs_v26',definer:false},
      {name:'read_pilot_v26',definer:true}
    ])
  assert.equal((await query(`select relrowsecurity from pg_class where oid='hydra_intel.pilot_release_v26'::regclass`))[0].relrowsecurity, true)
  await deny('anon', call)
  await deny('service_role', call)
  for (const role of ['anon','authenticated','service_role']) {
    const access = await query(`select has_table_privilege('${role}', 'hydra_intel.pilot_release_v26',
      'select, insert, update, delete, truncate, references, trigger') as granted`)
    assert.equal(access[0].granted, false)
    for (const table of ['briefs_v25','pilot_review_v25','evidence_v24','pilot_release_v26']) {
      await deny(role, 'select * from hydra_intel.' + table)
    }
  }
  assert.deepEqual(await readBriefs(), [], 'private reviews alone never publish')
  await run(`insert into hydra_intel.pilot_release_v26
    (company_id,employer,revision,urls,context,question,checked_at)
    select company_id,employer,revision,urls,context,question,checked_at
    from hydra_intel.pilot_review_v25`)
  assert.deepEqual(await readBriefs('{}'), [], 'no authenticated identity')
  assert.deepEqual(await readBriefs(JSON.stringify({...JSON.parse(claims),is_anonymous:true})), [], 'anonymous account')
  for (const role of ['anon', 'service_role', 'authenticated']) {
    await deny(role, 'select hydra_intel.read_pilot_v26()')
  }
  const published = await readBriefs()
  assert.equal(published.length,10)
  const fields = ['employer','hiring_at','openings','departments','facts','context','question','hypothesis','alternative'].sort()
  for (const brief of published) {
    assert.deepEqual(Object.keys(brief).sort(),fields,'unexpected top-level keys')
    for (const fact of brief.facts) assert.deepEqual(Object.keys(fact).sort(),['date','fact','source_type','url'])
    assert.equal(Boolean(brief.hypothesis),Boolean(brief.alternative),'partial hiring speculation')
  }
  assert.equal(published.filter(b => b.hypothesis && b.alternative).length,5)
  assert.equal(published.flatMap(b => b.facts).length,19)
  assert.doesNotMatch(JSON.stringify(published), /PRIVATE_|"review"|"token"|"checked_at"|"review_count"|"timeline"|"financial"|"updates"|"pilot_review"/)
  const demo = published.find(b => b.employer === profile)
  assert.deepEqual(demo.facts.map(f => f.url), ['https://test1.example/release/2','https://test1.example/release/1'])
  const others = published.filter(b => b.employer !== profile)
  for (const [label, edit] of Object.entries(held)) {
    await scenario(edit, async () => assert.deepEqual(await readBriefs(), others, label + ' must suppress only the affected employer'))
  }
  for (const edit of [
    mutateTimeline(`draft=draft||'{"departments":{"engineering":8,"sales":{"operator":"PRIVATE_DEPT"}}}'`),
    mutateTimeline(`draft=draft||'{"departments":{"PRIVATE_DEPT":12}}'`),
    mutateTimeline(`draft=draft||'{"openings":{"operator":"PRIVATE_COUNT"}}'`),
    rereview(`draft=draft||'{"hypothesis":{"operator":"PRIVATE_HYPOTHESIS"}}'`),
  ]) {
    await scenario(edit, async () => {
      const response = await readBriefs()
      assert.doesNotMatch(JSON.stringify(response), /PRIVATE_/, 'nested field leaked in ' + edit)
      assert.deepEqual(response, others)
    })
  }
  await scenario(mutateTimeline(`draft=draft||'{"openings":13,"departments":{"engineering":9,"sales":3,"unknown":1}}'`), async () => {
    const refreshed = await readBriefs()
    assert.equal(refreshed.length, 10, 'fresh counts alone should not invalidate a review')
    assert.equal(refreshed.find(b=>b.employer===profile).openings,13)
  })
  console.log('Passed permissions, zero implicit releases, 96 drafts, ten pilot releases, 19 selected facts, five pairs and',Object.keys(held).length,'isolated suppression cases')
} catch (err) {
  console.error(err.message,err.where ?? '',err.position ?? '')
  process.exitCode = 1
} finally {
  await db.close()
}
