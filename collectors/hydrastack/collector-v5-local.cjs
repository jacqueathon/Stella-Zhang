const fs = require('node:fs')
const args = process.argv.slice(2)
const start = Date.now()

process.on('exit', () => {
  console.log('====================================')
  console.log(
    'Seconds:',
    ((Date.now()-start)/1000).toFixed(1)
  )
  console.log(
    'Peak RAM MiB:',
    Math.ceil(process.resourceUsage().maxRSS/1024)
  )
  console.log('====================================')
})

async function run() {

  process.chdir(__dirname)

  if (
    !args.length ||
    (args.length === 1 && args[0] === '--save')
  ) {
    return require('./collector-v4.js')
  }

  const [
    mode,
    n='10',
    skip='0',
    site='greenhouse'
  ] = args

  if (
    mode !== '--discover' ||
    args.length > 4 ||
    !/^\d+$/.test(n) ||
    !/^\d+$/.test(skip) ||
    +n < 1 ||
    +n > 500 ||
    +skip >= 1000 ||
    !['greenhouse','lever','ashby'].includes(site)
  ) {
    throw Error('Use --discover 10 0 greenhouse')
  }

  require('dotenv').config()

  const {createClient} =
    require('@supabase/supabase-js')

  const {
    SUPABASE_URL,
    SUPABASE_SECRET_KEY
  } = process.env

  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw Error(
      'Check SUPABASE_URL and SUPABASE_SECRET_KEY in .env'
    )
  }

  const db = createClient(
    SUPABASE_URL,
    SUPABASE_SECRET_KEY
  )

  console.log('====================================')
  console.log(' HYDRASTACK COLLECTOR V5.1')
  console.log(' EMPLOYER DISCOVERY ENGINE')
  console.log('====================================')

  const {data,error} = await db
    .from('employer_prospects')
    .select('id,name,priority')
    .eq('discovery_status','candidate')
    .order('priority')
    .order('id')
    .range(0,999)

  if (error) throw error

  if (!data.length) {
    throw Error(
      'No candidates visible. Check database access.'
    )
  }

  const slug = p => p.name
    .toLowerCase()
    .replace(
      /[, .]+(inc|llc|corp|corporation|ltd|llp)\.?$/,
      ''
    )
    .replace(/[^a-z0-9]/g,'')

  const first = [
    'andurilindustries',
    'spacex',
    'thetradedesk'
  ]

  const rank = p =>
    first.includes(slug(p)) ? 0 : 1

  const batch = data
    .sort((a,b)=>rank(a)-rank(b))
    .slice(Number(skip),Number(skip)+Number(n))

  if (!batch.length) {
    throw Error('Offset exceeds available prospects')
  }

  const file =
    'discovery-'+site+'-'+start+'.jsonl'

  console.log('Mode: READ ONLY')
  console.log('Platform:',site)
  console.log('Total prospects:',data.length)
  console.log('Employers to test:',batch.length)
  console.log('Report:',file)
  console.log('====================================')

  let found = 0
  let checked = 0

  for (const p of batch) {

    checked++

    const t = slug(p)

    const url = {
      greenhouse:
        'https://boards-api.greenhouse.io/v1/boards/'
        +t+'/jobs',

      lever:
        'https://api.lever.co/v0/postings/'
        +t+'?mode=json&limit=1',

      ashby:
        'https://api.ashbyhq.com/posting-api/job-board/'
        +t
    }[site]

    const row = {
      name:p.name,
      id:p.id,
      site,
      token:t,
      url
    }

    try {

      if (!t) throw Error('No usable token')

      const r = await fetch(url,{
        signal:AbortSignal.timeout(20000)
      })

      row.http = r.status

      if (!r.ok) {
        throw Error(
          r.status===404
          ? 'No board at this address'
          : 'HTTP '+r.status
        )
      }

      const body = await r.json()

      const jobs =
        site==='lever' ? body : body.jobs

      if (!Array.isArray(jobs)) {
        throw Error('Unexpected response')
      }

      const job = jobs.find(j=>
        j &&
        j.isListed!==false &&
        (j.title || j.text) &&
        /^https:\/\//.test(
          j.absolute_url ||
          j.hostedUrl ||
          j.jobUrl
        )
      )

      row.status = job
        ? 'Review employer identity'
        : 'No usable listing'

      if (job) {

        row.sample =
          job.absolute_url ||
          job.hostedUrl ||
          job.jobUrl

        found++
      }

    } catch(e) {

      row.status = e.message

    }

    fs.appendFileSync(
      file,
      JSON.stringify(row)+'\n'
    )

    console.log('------------------------------------')
    console.log(`[${checked}/${batch.length}] ${p.name}`)
    console.log('Status:',row.status)

    if (row.sample) {
      console.log('Sample job:',row.sample)
    }

    if ([403,429].includes(row.http)) {
      throw Error('Access restricted. Stopped.')
    }

    await new Promise(resolve=>
      setTimeout(resolve,1200)
    )
  }

  console.log('====================================')
  console.log(' HYDRASTACK DISCOVERY SUMMARY')
  console.log('====================================')
  console.log('Employers checked:',checked)
  console.log('Possible boards:',found)
  console.log('Database writes: 0')
  console.log('Report saved:',file)
}

run().catch(e=>{
  console.error(e.message)
  process.exitCode=1
})
