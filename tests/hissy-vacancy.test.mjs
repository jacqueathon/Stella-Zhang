import test from 'node:test'
import assert from 'node:assert/strict'
import {employerFacts,factsCard,dutiesCard,release,storyCard,prepCard} from '../dist/hissy/vacancy.mjs'

const description=`Our company has been operating for 25 years.
OUR MISSION
We love technology.
YOUR MISSION
As a technician, you will develop prototypes.
RESPONSIBILITIES
Build a prototype.
Test it.
QUALIFICATIONS
Bachelor's degree or equivalent experience
7–15+ years of professional experience in mechanical design.
PREFERRED SKILLS AND EXPERIENCE
10+ years of experience managing projects.
COMPENSATION
Base Salary: $135,000 - $250,000`
test('A company introduction does not bury the actual work',()=>{
 const f=employerFacts(description,'Technician (Senior)')
 assert.match(f.role,/As a technician/)
 assert.deepEqual(f.work,['Build a prototype.','Test it.'])
 assert.match(f.years,/7–15\+/)
 assert.match(f.credential,/Bachelor/)
 assert.deepEqual(f.pay,['Base Salary: $135,000 - $250,000'])
 assert.doesNotMatch(factsCard(f),/10\+|25 years/)
})
test('Reviews, unlabelled prose and optional experience do not become requirements',()=>{
 const f=employerFacts(description,'Technician',['pay','responsibilities','qualifications'])
 assert.equal(factsCard(f)+dutiesCard(f),'')
 const raw=employerFacts('Our company has $100M in funding.\nPreferred qualifications\n10 years of experience leading projects.')
 assert.equal(factsCard(raw),'')
})
test('The public release reader accepts only complete active V13 stories',()=>{
 const story={state:'ready',version:13,context:'a',strategy:'b',question:'c'}
 assert.equal(release(story).state,'ready')
 for(const other of [{private:true},{version:12},{published:false},{stale:true},{question:''},{strategy:null}]){
  assert.throws(()=>release({...story,...other}))
 }
 assert.deepEqual(release({state:'pending',context:'held'}),{state:'pending'})
 assert.equal(release(null).state,'unavailable')
})
test('The status, employer quotes and published story render safely',()=>{
 const f=employerFacts('Responsibilities:\n<script>bad()</script>\nQualifications:\nSQL')
 assert.match(storyCard(f,'Example',{state:'pending'}),/Hold on, I’m doing my homework./)
 const story={state:'ready',context:'<img onerror>',strategy:'<script>',question:'<input>'}
 const html=storyCard(f,'<script>',story)+prepCard(story)+dutiesCard(f)
 assert.match(html,/V13 · Published/)
 assert.doesNotMatch(html,/<script>|<input>|<img onerror|Homework.svg/)
})

test('Only pending gets the barrier and no job description is echoed while checking or retrying',()=>{
 const f=employerFacts('Responsibilities:\nDraft contracts.')
 assert.equal(f.role,'Draft contracts.')
 for(const status of [undefined,null,{state:'error'},{state:'pending'}]){
   const html=storyCard(f,'Employer',status)
   assert.doesNotMatch(html,/Draft contracts|Role overview/)
   assert.equal(html.includes('&lt;Z2.0 Analysis Ongoing&gt;'),status?.state==='pending')
   assert.equal(html.includes('Homework.svg'),status?.state==='pending')
   assert.equal(html.replace(/<[^>]+>/g,'').includes('An in-depth analysis will appear here once it’s ready.'),status?.state==='pending')
 }
 assert.match(dutiesCard(f),/Draft contracts/)
 const posting=storyCard(f,'Employer',{state:'unavailable'})
 assert.match(posting,/Employer posting/)
 assert.doesNotMatch(posting,/Analysis Ongoing|Homework.svg|Z2.0ai/)
 const ready=storyCard(f,'Employer',{state:'ready',context:'Review commercial terms.'})
 assert.match(ready,/Review commercial terms/)
 assert.doesNotMatch(ready,/Draft contracts|Analysis Ongoing|Homework.svg|in-depth analysis/)
})
