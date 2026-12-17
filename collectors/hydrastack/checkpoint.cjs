'use strict'
const fs = require('node:fs')
const assert = require('node:assert/strict')

async function checkpoint(dir, db = null) {
  const files = fs.readdirSync(dir).filter(f =>
    /^(discovery-(greenhouse|lever|ashby)|careers)-\d+\.jsonl$/.test(f)
  ).sort()
  assert(files.length, 'No discovery reports found')
  const reports = files.map(file => {
    const path = require('node:path').join(dir, file)
    assert(fs.lstatSync(path).isFile(), 'Expected regular file: ' + file)
    const raw = fs.readFileSync(path, 'utf8')
    const rows = raw.trim().split(/\r?\n/).map((line, i) => {
      const result = JSON.parse(line)
      assert(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(result?.id) &&
        typeof result.status === 'string' && result.status.trim(), 'Invalid check in ' + file)
      return {report_file:file, line_no:i+1, prospect_id:result.id, result}
    })
    return {file, path, raw, rows}
  })
  let total = 0
  for (const {file, path, raw, rows} of reports) {
    if (db) {
      for (let i = 0; i < rows.length; i += 50) {
        const batch = rows.slice(i, i+50)
        const table = () => db.from('discovery_checks')
        const write = await table().upsert(batch, {
          onConflict:'report_file,line_no', ignoreDuplicates:true
        })
        if (write.error) throw write.error
        const read = await table().select('report_file,line_no,prospect_id,result')
          .eq('report_file',file).gte('line_no',i+1).lte('line_no',i+batch.length).order('line_no')
        if (read.error) throw read.error
        assert.deepStrictEqual(read.data,batch,'Verification failed for '+file)
      }
    }
    assert(fs.readFileSync(path,'utf8') === raw, 'Report changed. Retry after scans finish.')
    console.log(db ? 'Verified' : 'Preview', file, rows.length)
    total += rows.length
  }
  console.log(db ? 'UPLOAD VERIFIED' : 'NO WRITES', files.length, 'reports,', total, 'checks')
  return total
}

module.exports = checkpoint
if (require.main === module) {
  const args = process.argv.slice(2)
  let db = null
  if (args.length) {
    assert(args.length === 1 && args[0] === '--save', 'Usage: node checkpoint.cjs [--save]')
    require('dotenv').config({path:require('node:path').join(__dirname,'.env')})
    const {SUPABASE_URL, SUPABASE_SECRET_KEY, CHECKPOINT_PROJECT_REF} = process.env
    assert(CHECKPOINT_PROJECT_REF && SUPABASE_URL === 'https://' + CHECKPOINT_PROJECT_REF + '.supabase.co',
      'Check the target project and SUPABASE_URL (no trailing slash)')
    db = require('@supabase/supabase-js').createClient(SUPABASE_URL,SUPABASE_SECRET_KEY)
  }
  checkpoint(__dirname,db).catch(e => {console.error('STOPPED:', e.message); process.exitCode = 1})
}
