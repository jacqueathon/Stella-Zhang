import test from 'node:test'
import assert from 'node:assert/strict'
import {jobPage} from '../dist/hissy/guest/job.mjs'

const url='https://boards.greenhouse.io/example/jobs/4?gh_jid=4'
const row={url,title:'Analyst',employer:'Test',location:'Irvine',
 description:'Our company.\nAbout the role\nAnalyse campaigns.\nQualifications:\n• SQL\nBenefits:\nHealth'}
const render=job=>jobPage(job,url,()=>'')

test('guest job details use the exact posting, never a title match',()=>{
 assert.equal(render({...row,url:url.replace('gh_jid=4','gh_jid=5')}),'')
 assert.equal(render(null),'')
 const html=render(row)
 assert.match(html,/Checking for a published analysis/)
 assert.doesNotMatch(html.split('<aside>')[0],/Analyse campaigns|Analysis Ongoing/)
 assert.match(html.split('Read full job description')[1],/Analyse campaigns/)
 assert.match(html,/Experience and qualifications/)
 assert.match(html,/<li>SQL<\/li>/)
 assert.match(html,/Read full job description/)
 assert.equal(html.match(/target="_blank"/g).length,1)
 assert.ok(html.includes('href="'+url+'"'))
})

test('external copy is escaped and missing text never invents qualifications',()=>{
 const html=render({...row,title:'<button>Test',description:'<script>alert(1)</script>'})
 assert.doesNotMatch(html,/<script>|<button>/)
 assert.match(html,/&lt;script&gt;/)
 const empty=render({...row,description:null})
 assert.doesNotMatch(empty,/Experience and qualifications/)
 assert.match(empty,/description is unavailable/)
})
