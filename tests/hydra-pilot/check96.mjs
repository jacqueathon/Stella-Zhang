// Run against disposable PGlite 0.6.4. Only synthetic companies and accounts are used.
// node check96.mjs v24.sql v25.sql v26.sql edition_v30.sql rollout_v30.sql [featured.sql]
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const files = process.argv.slice(2)
assert.ok([5,6].includes(files.length), 'Supply V2.4, V2.5, V2.6, V3.0 edition and rollout migrations in order')
const read = file => readFileSync(file, 'utf8')
const db = new PGlite()
const run = sql => db.exec(sql)
const query = async (sql, params = []) => (await db.query(sql, params)).rows
const call = 'select public.hydra_intel_brief_v30($1::text) as brief'
const user = {sub:'ffffffff-ffff-4fff-8fff-000000000001',role:'authenticated',is_anonymous:false}
const name = n => 'Test employer ' + n
const one = 'company_id=(select id from roster where n=11)'

async function scenario(sql, test) {
  await run('savepoint scenario')
  try {
    await run(sql)
    return await test()
  } finally {
    await run('rollback to savepoint scenario; release savepoint scenario')
  }
}
const asUser = (test, claims = user) => scenario(
  "set local role authenticated; set local request.jwt.claims='" + JSON.stringify(claims) + "'", test)
const lookup = async employer => (await query(call, [employer])).map(r => r.brief)
const deny = (role, sql) => scenario('set local role ' + role,
  () => assert.rejects(query(sql), {code:'42501'}, role + ' was not denied ' + sql))

async function testChartBinding() {
  const ends = ['2024-03-31','2024-06-30','2024-09-30','2024-12-31','2025-03-31','2025-06-30']
  const bars = ['Mar 24','Jun 24','Sep 24','Dec 24','Mar 25','Jun 25'].map((quarter,i) => ({
    quarter, value:9+i, label:(9+i).toFixed(1), url:'https://test11.example/filing/'+i
  }))
  const chart = {unit:'US$ millions',yoy:'40.0%',extra:null,bars}
  const series = bars.map(({url,value},i) => ({
    end:ends[i], method:'reported', value:value*1e6, links:[{url}]
  }))
  const matches = async (chart,series) => (await query(
    'select hydra_intel.chart_matches_v30($1::jsonb,$2::jsonb) as valid',
    [JSON.stringify(chart),JSON.stringify(series)]))[0].valid
  assert.equal(await matches(null,[]),true)
  assert.equal(await matches(null,series),false)
  assert.equal(await matches(chart,[]),false)
  assert.equal(await matches(chart,series),true)
  assert.equal(await matches({...chart,yoy:'41.0%'},series),false)
  for (const edit of [{value:10},{label:'10.0'},{quarter:'Mar 23'},{url:'https://other.example/'}]) {
    const copy = structuredClone(chart)
    Object.assign(copy.bars[0],edit)
    assert.equal(await matches(copy,series),false)
  }
  series[2].method = 'estimated'
  assert.equal(await matches(chart,series),false)
  return chart
}

// The fixture has two usable facts and one deliberately private unselected update.
function compose({n,employer,hiring_at,openings,departments,updates}) {
  const facts = updates.slice(0,n<=10 ? 2 : 1).map(({date,fact,url}) => ({
    title:'Company announcement on ' + date, date, fact, url
  }))
  const edition = {
    employer, as_of:hiring_at, facts, chart:null,
    lead:'The company announced a new product.',
    reading:'A release does not establish the hiring plan.',
    hypotheses:n>10 && n%2===0 ? [] : [
      {title:'Launch',body:'A product team might be preparing for launch.'},
      {title:'Maintenance',body:'Engineers might support existing customers.'}
    ],
    work:'An engineer could check test results.',
    question:'Which product would I support?'
  }
  return {employer,hiring_at,openings,departments,edition}
}

const change = (table, edit) => 'update hydra_intel.' + table + ' set ' + edit + ' where ' + one
const timeline = edit => change('timelines_v23', edit)
const hidden = {
  'withdrawn edition':'delete from hydra_intel.rollout_v30 where ' + one,
  'changed name':"update public.companies set name='New name' where id=(select id from roster where n=11)",
  'changed website':"update public.companies set website='different.example' where id=(select id from roster where n=11)",
  'changed revision':change('rollout_v30', "revision=md5('outdated')"),
  'changed evidence':change('evidence_v24', "fact='A release was delayed.'") + " and url like '%/1'",
  'stale timeline':timeline("built_at=now()-interval '37 hours'"),
  'stale jobs':timeline("draft=draft||jsonb_build_object('hiring_at',now()-interval '37 hours')"),
  'future jobs':timeline("draft=draft||jsonb_build_object('hiring_at',now()+interval '1 minute')"),
  'mismatched upstream snapshot':change('packets_v21', "assembled=now()-interval '1 minute'"),
  'inconsistent totals':timeline(`draft=draft||'{"openings":13}'`),
  'private title group':timeline(`draft=draft||'{"departments":{"PRIVATE_GROUP":12}}'`),
  'negative listing count':timeline(`draft=draft||'{"departments":{"sales":13,"unknown":-1}}'`)
}

try {
  await run('begin')
  await run(read(new URL('fixture.sql', import.meta.url)))
  for (const file of files.slice(0,2)) await run(read(file))
  await run(read(new URL('reviews.sql', import.meta.url)))
  for (const file of files.slice(2)) await run(read(file))
  const chart = await testChartBinding()
  const table = 'hydra_intel.rollout_v30'
  assert.equal((await query(`select relrowsecurity from pg_class where oid='${table}'::regclass`))[0].relrowsecurity,true)
  assert.deepEqual(await query(`select proname,prosecdef from pg_proc where oid in
    ('public.hydra_intel_brief_v30(text)'::regprocedure,'hydra_intel.read_company_v30(text)'::regprocedure)
    order by proname`), [
    {proname:'hydra_intel_brief_v30',prosecdef:false},{proname:'read_company_v30',prosecdef:true}
  ])
  for (const role of ['anon','authenticated','service_role']) {
    if (role!=='authenticated') await deny(role,'select public.hydra_intel_brief_v30(null)')
    await deny(role,'select hydra_intel.read_company_v30(null)')
    await deny(role,'select * from ' + table)
    const access = await query(`select has_table_privilege('${role}','${table}',
      'select, insert, update, delete, truncate, references, trigger') as granted`)
    assert.equal(access[0].granted,false)
  }
  await asUser(async () => {
    assert.deepEqual(await lookup(null), [], 'reviews alone cannot publish the directory')
    assert.deepEqual(await lookup(name(11)), [], 'drafts alone cannot publish a brief')
  })
  const rows = await query(`select r.n, b.employer, draft->>'hiring_at' hiring_at, draft->'openings' openings,
    draft->'departments' departments, draft->'updates' updates
    from hydra_intel.review_input_v25 b join roster r on b.company_id=r.id order by r.n`)
  assert.equal(rows.length,96)
  const expected = rows.map(compose)
  const editions = JSON.stringify(expected.map(row=>row.edition))
  await query(`insert into hydra_intel.edition_v30
    (company_id,employer,revision,urls,context,question,checked_at,edition)
    select r.company_id,r.employer,r.revision,r.urls,r.context,r.question,r.checked_at,e
    from hydra_intel.pilot_review_v25 r join jsonb_array_elements($1::jsonb) e on r.employer=e->>'employer'`,[editions])
  await asUser(async () => {
    assert.equal((await lookup(null)).length,10)
    assert.deepEqual(await lookup(name(1)),[expected[0]])
    assert.deepEqual(await lookup(name(11)),[])
  })
  await query(`insert into hydra_intel.rollout_v30 (company_id,employer,website,revision,edition)
    select r.company_id,r.employer,c.website,r.revision,e from hydra_intel.review_input_v25 r
    join public.companies c on c.id=r.company_id and c.name=r.employer
    join jsonb_array_elements($1::jsonb) e on r.employer=e->>'employer'
    where r.draft->'pilot'='false'`,[editions])
  assert.equal((await query('select count(*)::int as n from ' + table))[0].n,86)
  for (const claims of [{},{...user,is_anonymous:true}]) {
    await asUser(async () => {
      for (const requested of [null,name(1),name(11)]) assert.deepEqual(await lookup(requested),[])
    },claims)
  }
  await asUser(async () => {
    const directory = await lookup(null)
    assert.deepEqual(directory.sort((a,b)=>a.employer.localeCompare(b.employer)),
      expected.map(({employer})=>({employer})).sort((a,b)=>a.employer.localeCompare(b.employer)))
    for (const requested of ['', 'Unknown', name(11).toUpperCase(), name(11)+' ', 'Test employer %']) {
      assert.deepEqual(await lookup(requested), [], 'only exact employer identities qualify')
    }
    const all = []
    for (const row of expected) {
      const result = await lookup(row.employer)
      assert.deepEqual(result,[row],row.employer)
      all.push(...result)
    }
    assert.doesNotMatch(JSON.stringify(all), /PRIVATE_|"checked_at"|"review"|"timeline"|"revision"|"company_id"/)
    assert.equal((await query('select public.hydra_pilot_briefs_v30()')).length,10)
  })
  for (const edit of [
    e=>{ e.hypotheses.pop() }, e=>{ e.facts=[] }, e=>{ e.facts[0].url='http://test11.example/insecure' },
    e=>{ e.employer=name(12) }, e=>{ e.notes='PRIVATE_NOTES' }, e=>{ e.facts[0].raw='PRIVATE_FACT' },
    e=>{ e.hypotheses[0].notes='PRIVATE_ANGLE' }
  ]) {
    const copy = structuredClone(expected[10].edition)
    edit(copy)
    await scenario('select 1', () => assert.rejects(
      query('update hydra_intel.rollout_v30 set edition=$1::jsonb where '+one,[JSON.stringify(copy)]),{code:'23514'}))
  }
  if (files.length===6) {
    const first = async () => (await lookup(null))[0].employer
    await scenario('select 1', async () => {
      await query("update hydra_intel.edition_v30 set edition=jsonb_set(edition,'{chart}',$1::jsonb) where employer=$2",
        [JSON.stringify(chart),name(4)])
      await asUser(async () => assert.equal(await first(),name(4)))
    })
    await scenario("update hydra_intel.pilot_review_v25 set question='Which department would I work in?' where employer='Test employer 1'",
      () => asUser(async () => assert.equal(await first(),name(10))))
    // The pilot has two facts per brief, the rollout one. Volume only breaks ties.
    await scenario(`update hydra_intel.timelines_v23 set
      draft=draft||'{"openings":50,"departments":{"engineering":50}}' where employer='${name(11)}'`,
      () => asUser(async () => assert.equal(await first(),name(1))))
    await scenario(`update hydra_intel.timelines_v23 set
      draft=draft||'{"openings":25,"departments":{"engineering":25}}' where employer='${name(3)}'`,
      () => asUser(async () => {
        const names=(await lookup(null)).map(d=>d.employer)
        assert.equal(names[0],name(3))
        assert.deepEqual(names.slice(1),names.slice(1).sort())
      }))
    await scenario("update hydra_intel.timelines_v23 set built_at=now()-interval '37 hours' where employer='Test employer 1'",
      () => asUser(async () => assert.equal(await first(),name(10))))
    await scenario("update hydra_intel.timelines_v23 set built_at=now()-interval '37 hours'",
      () => asUser(async () => assert.equal((await lookup(null)).length,96)))
  }
  for (const [label,sql] of Object.entries(hidden)) {
    await scenario(sql, () => asUser(async () => {
      assert.deepEqual(await lookup(name(11)),[],label)
      assert.deepEqual(await lookup(name(12)),[expected[11]],label+' must leave other employers available')
      if (label==='stale timeline') assert.equal((await lookup(null)).length,96)
      if (label==='withdrawn edition') assert.equal((await lookup(null)).length,95)
    }))
  }
  await scenario("update hydra_intel.pilot_review_v25 set question='Which department would I work in?' where employer='Test employer 1'",
    () => asUser(async () => {
      assert.deepEqual(await lookup(name(1)),[],'a changed pilot review must still suppress its brief')
      assert.deepEqual(await lookup(name(11)),[expected[10]])
    }))
  await scenario(timeline(`draft=draft||'{"openings":13,"departments":{"engineering":9,"sales":3,"unknown":1}}'`),
    () => asUser(async () => {
      assert.deepEqual(await lookup(name(11)),[{...expected[10],openings:13,departments:{engineering:9,sales:3,unknown:1}}])
    }))
  console.log('Passed 96 exact lookups, protected directory, access controls, pilot gates, charts, invalid editions, rolling counts and',
    Object.keys(hidden).length,'isolated suppression cases')
} finally {
  await db.close()
}
