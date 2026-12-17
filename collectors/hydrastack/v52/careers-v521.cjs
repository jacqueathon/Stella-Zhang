const fs = require('node:fs')
const https = require('node:https')
const dns = require('node:dns')
const ip = require('ipaddr.js')
const robots = require('robots-parser')
const {load} = require('cheerio')
const {parse} = require('csv-parse/sync')

const wait = ms =>
  new Promise(r => setTimeout(r,ms))

const bot = 'HydraStackDiscovery'

const seeds = new Map(Object.entries({

  'BOEING':
    'https://jobs.boeing.com/',

  'THE IRVINE COMPANY':
    'https://careers.irvinecompany.com/',

  'GOLDEN STATE FOODS LLC':
    'https://careers.goldenstatefoods.com/',

  'PROVIDENCE':
    'https://providence.jobs/',

  'HYUNDAI AUTOEVER AMERICA LLC':
    'https://hyundaiautoeveramerica.applytojob.com/',

  'EXPERIAN':
    'https://www.experian.com/careers/index',

  'ANDURIL INDUSTRIES':
    'https://www.anduril.com/careers'

}))

function safe(value) {

  const u = new URL(value)

  if (
    u.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)
  ) {
    throw Error('Invalid domain')
  }

  u.hash = ''

  return u
}

function get(u) {

  return new Promise((resolve,reject)=>{

    const req = https.get(u,{

      agent:false,

      family:4,

      signal:AbortSignal.timeout(12000),

      headers:{
        'User-Agent':bot
      },

      lookup(host,opts,cb) {

        dns.lookup(host,4,(err,a)=>{

          if(err) return cb(err)

          if(ip.parse(a).range()!=='unicast') {
            return cb(Error('Non-public IP'))
          }

          cb(null,a,4)
        })
      }

    }, async res=>{

      try {

        const code = res.statusCode

        if(code!==200) {

          resolve({
            code,
            to:res.headers.location
          })

          res.destroy()

          return
        }

        let body=''

        res.setEncoding('utf8')

        for await(const chunk of res) {

          body+=chunk

          if(body.length>3000000) {
            throw Error('Page too large')
          }

        }

        resolve({code,body})

      } catch(e) {

        reject(e)

      }

    })

    req.on('error',reject)

  })

}

async function discover(start) {

  let u = safe(start)

  for(let i=0;i<4;i++) {

    const policy = new URL('/robots.txt',u)

    const r = await (async () => {

      let target = policy
      const seen = new Set()

      for (let i = 0; i <= 5; i++) {

        if (seen.has(target.href)) {
          throw Error('robots redirect loop')
        }

        seen.add(target.href)

        const reply = await get(target)

        if (![301,302,303,307,308].includes(reply.code)) {

          if (i && reply.code === 404) {
            throw Error('Redirected robots missing')
          }

          if (/^\s*<(?:!doctype|html)/i.test(reply.body || '')) {
            throw Error('robots returned HTML')
          }

          return reply
        }

        if (!reply.to) {
          throw Error('robots missing redirect address')
        }

        target = safe(new URL(reply.to, target))

      }

      throw Error('robots redirect limit')

    })()

    if(r.code!==404 && r.code!==200) {
      throw Error('robots HTTP '+r.code)
    }

    const rules = robots(
      policy.href,
      r.body||''
    )

    if(!rules.isAllowed(u.href,bot)) {
      throw Error('Disallowed by robots')
    }

    const seconds = Math.max(
      1,
      rules.getCrawlDelay(bot)||0
    )

    if(seconds>30) {
      throw Error('Long crawl delay')
    }

    await wait(seconds*1000)

    const page = await get(u)

    if(
      [301,302,303,307,308].includes(page.code)
      && page.to
    ) {

      u = safe(new URL(page.to,u))

      continue
    }

    if(page.code!==200) {
      throw Error('HTTP '+page.code)
    }

    const $ = load(page.body)

    const links = new Set()

    $('a[href]').each((_,a)=>{

      const href = $(a).attr('href').trim()

      if(!href || href.startsWith('#')) {
        return
      }

      const pattern =
        /career|\bjobs\b|join our team|work with us|open positions|myworkdayjobs|smartrecruiters|icims|greenhouse\.io|lever\.co|ashbyhq/i

      if(!pattern.test(
        href+' '+$(a).text()
      )) {
        return
      }

      try {

        const v = safe(new URL(href,u))

        if(
          v.href!==u.href &&
          !/(^|\.)(indeed|linkedin)\.com$/.test(
            v.hostname
          )
        ) {

          links.add(v.href)

        }

      } catch {}

    })

    return {

      page:u.href,

      title:$('title')
        .first()
        .text()
        .trim()
        .slice(0,120),

      links:[...links].slice(0,8)

    }

  }

  throw Error('Redirect limit')

}

async function main() {

  require('dotenv').config()

  const {createClient} =
    require('@supabase/supabase-js')

  const db = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY
  )

  console.log('======================================')
  console.log(' HYDRASTACK COLLECTOR V5.2.1')
  console.log(' CAREER WEBSITE DISCOVERY')
  console.log('======================================')
  console.log('Mode: READ ONLY')

  const {data,error} = await db
    .from('employer_prospects')
    .select('id,name,website,notes,priority')
    .order('priority')
    .order('id')
    .range(0,999)

  if(error) throw error

  if(!data.length) {
    throw Error('No visible prospects')
  }

  const sites = new Map()

  if(fs.existsSync('Report.csv')) {

    const rows = parse(
      fs.readFileSync('Report.csv'),
      {
        columns:true,
        bom:true,
        skip_empty_lines:true,
        trim:true
      }
    )

    console.log('CSV loaded:',rows.length)

    for(const x of rows) {

      const w = x['WEB PAGE']

      if(!w || w.includes('@')) {
        continue
      }

      try {

        sites.set(
          x['ACCOUNT NUMBER'],
          safe(
            'https://'+w.replace(/^https?:\/\//i,'')
          ).origin
        )

      } catch {}

    }

  } else {

    console.log('Report.csv not found.')
    console.log('Using available starting websites.')

  }

  const queue = data.map(p=>{

    const seed = seeds.get(
      p.name.toUpperCase()
    )

    const account =
      p.notes?.match(/licence\s+(\d+)/i)?.[1]

    return {

      id:p.id,

      name:p.name,

      start:
        seed ||
        p.website ||
        sites.get(account),

      source:
        seed?'seed':
        p.website?'database':'CSV'

    }

  }).filter(x=>x.start)
    .sort((a,b)=>
      Number(b.source==='seed')-
      Number(a.source==='seed')
    )

  const count = Number(process.argv[2]||10)

  const offset = Number(process.argv[3]||0)

  if(
    !Number.isInteger(count) ||
    count<1 ||
    count>500 ||
    !Number.isInteger(offset) ||
    offset<0
  ) {

    throw Error('Use node v52/careers.cjs 10 0')

  }

  const file =
    'careers-'+Date.now()+'.jsonl'

  console.log('Total prospects:',data.length)

  console.log(
    'With starting URLs:',
    queue.length
  )

  console.log('Report:',file)

  console.log('======================================')

  const batch = queue.slice(
    offset,
    offset+count
  )

  if(!batch.length) {
    throw Error('No more URLs in this batch')
  }

  let checked = 0
  let found = 0
  let failed = 0

  const startTime = Date.now()

  for(const x of batch) {

    checked++

    try {

      Object.assign(
        x,
        await discover(x.start)
      )

      x.status =
        x.links.length || x.source==='seed'
        ? 'Review'
        : 'No static link'

      if(x.links.length) {
        found++
      }

    } catch(e) {

      x.status = e.message

      failed++

    }

    fs.appendFileSync(
      file,
      JSON.stringify(x)+'\n'
    )

    console.log('--------------------------------------')

    console.log(
      `[${checked}/${batch.length}] ${x.name}`
    )

    console.log('Source:',x.source)

    console.log('Website:',x.start)

    console.log('Status:',x.status)

    if(x.links?.length) {

      console.log(
        'Potential career links:',
        x.links.length
      )

      for(const link of x.links.slice(0,3)) {

        console.log('  -',link)

      }

    }

    await wait(1200)

  }

  console.log('======================================')
  console.log(' HYDRASTACK V5.2.1 SUMMARY')
  console.log('======================================')

  console.log('Employers checked:',checked)

  console.log(
    'Employers with candidate links:',
    found
  )

  console.log(
    'Request failures or restrictions:',
    failed
  )

  console.log('Database writes: 0')

  console.log('Report saved:',file)

  console.log(
    'Execution time:',
    ((Date.now()-startTime)/1000).toFixed(1),
    'seconds'
  )

  console.log(
    'Peak RAM:',
    Math.ceil(process.resourceUsage().maxRSS/1024),
    'MiB'
  )

  console.log('======================================')

}

main().catch(e=>{

  console.error(e.message)

  process.exitCode=1

})
