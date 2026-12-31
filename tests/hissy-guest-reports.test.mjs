import test from 'node:test'
import assert from 'node:assert/strict'
import {waveChart,registration,guestDirectory} from '../dist/hissy/guest/insights.mjs'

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

test('unknown employers default to registration and never render a report',()=>{
 const dir=guestDirectory()
 const panel=dir.gate('<Test>')
 assert.equal(panel,registration('<Test>'))
 assert.match(panel,/&lt;Test&gt;/)
 assert.match(panel,/href="\/account\/\?view=signup"/)
 assert.equal(dir.prepare({employer:'Test',forecast},'Test',()=>assert.fail()),null)
 assert.equal(dir.prepare({employer:'Other'},'Test',()=>assert.fail()),null)
})
