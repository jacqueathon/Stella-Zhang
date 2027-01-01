import {experienceLine} from '../job-journey.mjs'
import {escapeHtml as esc} from '../core.mjs'
import {projectUrl,publicKey} from '../account/config.mjs'

// Preserve employer wording, including seniority, pay periods and location qualifiers.
const headings=[
 ['work',/^(?:(?:key|main|primary|core|your|essential|job|role) )?(?:responsibilities|duties|functions|duties and responsibilities|what you(?: will|[’']ll) do|what you do|what you[’']ll be doing|what to expect|the work|responsibilities include)$/i],
 ['preferred',/^(?:preferred|desired|bonus|nice to have|additional|plus)(?: skills and experience| qualifications| skills| experience| requirements| points)?$/i],
 ['needs',/^(?:(?:basic|required|minimum|essential|technical|key) )*(?:qualifications?|requirements?|experience|skills|education|background|skills and experience|experience and qualifications|education and experience|qualifications and skills|what (?:you bring|you['’]ll bring|you['’]ll need|we['’]re looking for|we are looking for)|who you are|about you|must have)$/i],
 ['intro',/^(?:about (?:the |this )?(?:role|position|job|opportunity)|the role|role (?:overview|summary)|job summary|your mission|the opportunity|position summary|your impact|the position)$/i],
 ['pay',/^(?:(?:annual|base|hourly|estimated) )?(?:salary|compensation|pay)(?: range| and benefits)?$/i],
 ['other',/^(?:our |about |benefits|perks|what we offer|equal |why |company |how to apply|location|legal |diversity|working at |what we provide|accommodation)/i]
]
const short=(s,n=315)=>s.length<=n?s:s.slice(0,n).replace(/\s+\S*$/,'')+'…'
const money=/(?:[$£€]\s*\d|\bUSD\s*\d)/i
export function employerFacts(description,title='',held=[]){
 const groups={work:[],needs:[],preferred:[],intro:[],pay:[],other:[]}
 const lines=description.split(/\r?\n/).map(s=>s.trim().replace(/^(?:#{1,6}|[-•▪*])\s+/,'')).filter(Boolean)
 let group='other'
 for(const line of lines){
   const [label,...rest]=line.split(':')
   const key=label.replace(/[?*.]+$/,'').replace(/\s*&\s*/g,' and ').trim()
   const match=key.length<75&&headings.find(([,re])=>re.test(key))
   if(match){
     group=match[0]
     if(!rest.join(':').trim())continue
   }else if(line.length<70&&(/^[A-Z][A-Z /&-]{4,}$/.test(line)||line.endsWith(':'))){
     group='other'
     continue
   }
   if(line.length<490&&(group==='pay'||/\b(pay|salary|compensation|per hour|hourly|per year|annual|wage)\b/i.test(line))&&money.test(line)){
     groups.pay.push(line)
     continue
   }
   if(group!=='pay'&&line.length<900)groups[group].push(match?rest.join(':').trim():line)
 }
 const work=held.includes('responsibilities')?[]:[...new Set(groups.work)]
 const needs=held.includes('qualifications')?[]:[...new Set(groups.needs)]
 const years=held.includes('qualifications')?'':experienceLine(description)?.line||''
 const credential=needs.find(s=>s!==years&&/degree|bachelor|licen[sc]e|certification|diploma/i.test(s))||needs.find(s=>s!==years&&!/prefer|years?\b/i.test(s))||''
 const role=groups.intro.find(s=>/^(?:as (?:a|an|the) |you (?:will|are)|you['’]ll )/i.test(s))||
   groups.intro[0]||lines.find(s=>title&&s.length>title.length+15&&s.toLowerCase().includes(title.toLowerCase()))||
   work[0]||lines.find(s=>/^(?:as (?:a|an|the) |you (?:will|are)|you['’]ll )/i.test(s))||''
 return {role:short(role),work,years,credential,pay:held.includes('pay')?[]:[...new Set(groups.pay)]}
}

const list=lines=>'<ul>'+lines.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'
export function factsCard(f){
 const fields=[['Salary',f.pay[0]?.replace(/^salary:\s*/i,'')],['Experience',f.years],['Qualifications',f.credential]].filter(([,s])=>s)
 if(!fields.length)return ''
 return '<div class="hs-facts"><h2>What the role asks for</h2><div class="hs-fields">'+fields.map(([name,s])=>
   '<div><strong>'+name+'</strong><p>'+esc(s)+'</p>'+(name==='Salary'&&f.pay.length>1?'<details><summary>More pay details</summary>'+list(f.pay.slice(1))+'</details>':'')+'</div>').join('')+'</div></div>'
}
export function dutiesCard(f){
 if(!f.work.length)return ''
 return '<div class="hs-duties"><h2>Responsibilities</h2>'+list(f.work.slice(0,3))+
   (f.work.length>3?'<details><summary>Show all responsibilities</summary>'+list(f.work.slice(3))+'</details>':'')+'</div>'
}

export function storyCard(f,company,story){
 // Only a confirmed pending response means an analysis is in progress.
 // Never flash the employer's copy in this slot during the initial check.
 if(!story)return '<div class="hs-reading hs-check"><div class="hs-copy">Checking for a published analysis…</div></div>'
 if(story.state==='pending')return `<div class="hs-reading hs-construction">
   <div class="hs-site">
     <div class="hs-barrier">
       <i aria-hidden="true"></i><i aria-hidden="true"></i>
       <h2>&lt;Z2.0 Analysis Ongoing&gt;</h2>
     </div>
     <img src="/hissy/Homework.svg" alt="Hold on, I’m doing my homework.">
   </div>
   <div class="hs-copy">
     <small><svg aria-hidden="true" viewBox="0 0 28 26" width="26" height="24">
       <path fill="#5085ea" d="M10 3Q11 13 20 14Q11 15 10 25Q9 15 0 14Q9 13 10 3Z"/>
       <path fill="#fabb39" d="M21 0Q22 6 28 7Q22 8 21 14Q20 8 14 7Q20 6 21 0Z"/>
     </svg><span>An <strong>in-depth analysis</strong> will appear here once it’s ready.</span></small>
   </div>
 </div>`
 const ready=story.state==='ready'
 const failed=story.state==='error'
 const label=ready?'V13 · Published':failed?'Check unavailable':'Employer posting'
 const title=ready?'Inside this opening at '+company:failed?'Analysis unavailable':'Role overview'
 const body=ready?story.context:failed?'We couldn’t check for a story. We’ll try again automatically.':
   f.role||'See the employer’s requirements and full description below.'
 const art=ready?'Hissy-Research':'Hissy-Story'
 return `<div class="hs-reading">
   <div class="hs-copy"><div class="hs-stamp">${ready||failed?'<b>✦ Z2.0ai</b>':''}<span>${label}</span></div>
   <h2>${esc(title)}</h2><p>${esc(body)}</p></div>
   <img src="/hissy/${art}.svg" alt="">
 </div>`
}

export function prepCard(story){
 return `<div class="hs-prep"><h2>How to approach this role</h2><p>${esc(story.strategy)}</p>
   <strong>Ask the team</strong><p>${esc(story.question)}</p></div>`
}

// Only a reviewed role can fill the story card. A private report is never a fallback.
export function release(data){
 if(data===null)return {state:'unavailable'}
 if(data?.state==='pending')return {state:'pending'}
 if(data?.state==='ready'&&data.version===13&&!data.private&&data.published!==false&&!data.stale&&
   ['context','strategy','question'].every(k=>typeof data[k]==='string'&&data[k].trim()))
   return {state:'ready',context:data.context,strategy:data.strategy,question:data.question}
 throw Error('Invalid story response')
}

export function watchStory(url,description,signal,paint){
 if(signal.aborted)return
 if(!url||!/^https:\/\/[^?#]+(?:\?gh_jid=\d+)?$/.test(url)||!description||!projectUrl)return paint({state:'unavailable'})
 let timer,busy=false,done=false,last=0,body,failures=0
 function stop(){
   clearTimeout(timer)
   document.removeEventListener('visibilitychange',visibility)
 }
 function visibility(){
   clearTimeout(timer)
   if(!document.hidden&&!busy&&!done)schedule(Math.max(0,5000-(Date.now()-last)))
 }
 function schedule(ms){
   clearTimeout(timer)
   if(!signal.aborted&&!document.hidden&&!done)timer=setTimeout(check,ms)
 }
 async function check(){
   if(document.hidden||signal.aborted||busy||done)return
   busy=true
   last=Date.now()
   let value
   try{
     if(!body){
       const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(description))
       const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
       body=JSON.stringify({p_url:url,p_digest:digest})
     }
     if(signal.aborted)return
     const response=await fetch(projectUrl+'/rest/v1/rpc/hissy_story',{
       method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
       signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),
       headers:{apikey:publicKey,'Content-Type':'application/json'},body
     })
     if(!response.ok)throw Error('Story unavailable')
     value=release(await response.json())
     failures=0
   }catch{
     value={state:'error'}
     failures++
   }finally{busy=false}
   if(signal.aborted)return
   done=value.state==='ready'||value.state==='unavailable'
   if(done)stop()
   else schedule(60000*Math.min(5,2**Math.min(3,failures)))
   paint(value)
 }
 signal.addEventListener('abort',stop,{once:true})
 document.addEventListener('visibilitychange',visibility)
 check()
}
