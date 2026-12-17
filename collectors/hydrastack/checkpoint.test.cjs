const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const checkpoint = require('./checkpoint.cjs')

test('preview, upload, retry and conflicting report', async t => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'checks-'))
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}))
  const file = path.join(dir,'careers-123.jsonl')
  const row = JSON.stringify({id:'00000000-0000-0000-0000-000000000001',status:'Review'})
  fs.writeFileSync(file,(row+'\n').repeat(51))
  const saved = new Map()
  const db = {from(table) {
    assert.equal(table,'discovery_checks')
    return {
      upsert(batch, opts) {
        assert.equal(opts.ignoreDuplicates,true)
        for (const r of batch) if (!saved.has(r.line_no)) saved.set(r.line_no,r)
        return {}
      },
      select() { return this }, eq() { return this },
      gte(k,a) { this.a=a; return this }, lte(k,b) { this.b=b; return this },
      order() { return {data:[...saved.values()].slice(this.a-1,this.b)} }
    }
  }}
  assert.equal(await checkpoint(dir),51)
  assert.equal(await checkpoint(dir,db),51)
  assert.equal(await checkpoint(dir,db),51)
  assert.equal(saved.size,51)
  fs.writeFileSync(file,row.replace('Review','Changed'))
  await assert.rejects(checkpoint(dir,db), /Verification failed/)
  fs.writeFileSync(file,'{}')
  await assert.rejects(checkpoint(dir,db), /Invalid check/)
})
