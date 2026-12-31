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
 assert.match(storyCard(f,'Example',{state:'pending'}),/Hold on. I’m doing my homework./)
 const story={state:'ready',context:'<img onerror>',strategy:'<script>',question:'<input>'}
 const html=storyCard(f,'<script>',story)+prepCard(story)+dutiesCard(f)
 assert.match(html,/V13 · Published/)
 assert.doesNotMatch(html,/<script>|<input>|<img onerror|Homework.svg/)
})
