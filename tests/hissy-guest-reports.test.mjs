import test from 'node:test'
import {withCoverage} from '../dist/company-coverage.mjs'
import assert from 'node:assert/strict'
import {waveChart,category,categories,guestDirectory} from '../dist/hissy/guest/insights.mjs'

const forecast={year:2027,as_of:'2026-12-31T00:00:00Z',probabilities:[0,.26,.68,1]}
const now=Date.parse(forecast.as_of)
test('quarterly forecasts retain real zeroes and describe the hiring signal',()=>{
 const chart=waveChart(forecast,'A & B',now)
 assert.deepEqual(chart.match(/\d+%<\/b>/g),['0%</b>','26%</b>','68%</b>','100%</b>'])
 assert.match(chart,/A &amp; B/)
 assert.match(chart,/Experimental/)
 assert.match(chart,/don’t predict your chances/)
})

test('incomplete, malformed or expired forecasts produce no chart',()=>{
 for(const probabilities of [[],[1,0,1],[1,0,1,null],[1,0,1,-1],[0,1,1,1.1],[0,1,1,'1']]){
   assert.equal(waveChart({...forecast,probabilities},'Test',now),'')
 }
 for(const time of [now-3600000,now+72*3600000])assert.equal(waveChart(forecast,'Test',time),'')
})

test('coverage groups organise the pilot without restricting any released brief',()=>{
 assert.equal(category({report:true,outlook:true,featured:true}),0)
 assert.equal(category({report:true,outlook:false,featured:true}),2)
 assert.equal(category({report:false,outlook:true}),3)
 assert.equal(category({report:true,outlook:false,featured:false}),4)
 assert.equal(category({report:true,outlook:true,featured:false}),1)
 assert.equal(categories.length,5)
 assert.doesNotMatch(categories.join(' '),/register|account required/i)
 const dir=guestDirectory()
 const report={html:'Reviewed report',at:now}
 const result=dir.prepare({employer:'Test',report},'Test',r=>r)
 assert.equal(result.html,report.html)
 assert.equal(result.forecast,'')
 assert.equal(result.cutoff,now+36*3600000)
})

test('a missing report or a mismatched company cannot render a brief',()=>{
 const dir=guestDirectory()
 assert.equal(dir.prepare({employer:'Test'},'Test',()=>null),null)
 assert.equal(dir.prepare({employer:'Other'},'Test',()=>assert.fail()),null)
})

test('member coverage uses exact employer names and adds only forecast-only choices',()=>{
 const members=[{employer:'A Co'},{employer:'B Co'}]
 const rows=withCoverage(members,[
   {employer:'A Co',featured:true,outlook:true,report:true},
   {employer:'B CO',outlook:true,report:true},
   {employer:'C Co',outlook:true,report:false}
 ])
 assert.deepEqual(rows.map(row=>[row.employer,category(row)]),[['A Co',0],['B Co',4],['C Co',3]])
 assert.deepEqual(withCoverage(members,[]).map(row=>row.employer),['A Co','B Co'])
})
