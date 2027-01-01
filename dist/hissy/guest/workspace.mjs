import {installJobSharing,readSharedJob} from '../../job-share.mjs'
import {mountGuide} from '../../student-start.mjs'
import {menu,installMenus,brain,dish} from '../navigation.mjs'
import {welcomeMessage} from '../welcome.mjs'
import {dashboard,guestBriefing} from './dashboard.mjs'
import { projectUrl, publicKey } from '../../account/config.mjs'
import { escapeHtml as esc } from '../../core.mjs'
import { companyLogo, installLogoFallback } from '../../company-logos.mjs'

const paths={
 Home:'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
 Jobs:'M3 7h18v13H3ZM8 7V4h8v3M3 11q9 5 18 0M12 12v3',
 Network:'M9 12a4 4 0 1 0-.1 0M2 20v-1q0-5 7-5t7 6M16 4a4 4 0 0 1 0 8M18 15q4 0 4 5',
 Events:'M3 5h18v16H3ZM3 10h18M7 3v4M17 3v4M7 14h2M12 14h2M7 17h2',
 Tasks:'M8 5H4v16h16V5h-4M8 3h8v4H8ZM8 14l3 3 5-6',
 Progress:'M3 14h4v7H3ZM10 9h4v12H10ZM17 3h4v18h-4Z',
 Guide:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15'
}
const icon=name=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const art=name=>`<img src="/hissy/${name}.svg" alt="">`
const num=n=>n.toLocaleString('en-GB')
const date=d=>d&&Number.isFinite(Date.parse(d))?new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Unavailable'
const size=20
const topNav=`<a href="#home">${icon('Home')}Home</a>
 ${menu('jobs','Jobs',icon('Jobs'),`<a href="#jobs">${icon('Jobs')}Explore Jobs</a><a href="#insights">${brain}Company Insights</a><a href="#radar">${dish}Hiring Radar</a>`)}
 <button data-private="network">${icon('Network')}Network</button>
 <a href="#events">${icon('Events')}Events</a>
 ${menu('tasks','Tasks',icon('Tasks'),`<button data-private="tasks">${icon('Tasks')}My tasks</button><button data-private="progress">${icon('Progress')}Progress</button>`)}`
const personal={follow:'Follow employer',profile:'My profile',network:'Network',tasks:'My tasks',progress:'Progress'}
Object.assign(personal,{live:'My matches',saved:'Saved jobs',jobs:'Archive',paths:'Explore career paths',events:'Upcoming Events',styles:'Career Styles'})
const view=()=>['#jobs','#radar','#insights','#events'].includes(location.hash)?location.hash.slice(1):'home'
function employerLink(job){
 let url
 try{url=new URL(job.url)}catch{return ''}
 if(url.protocol!=='https:'||url.username||url.password||url.port||
   !/^(?:boards\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|jobs\.smartrecruiters\.com|[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com)$/.test(url.hostname))return ''
 return url.href
}
function detailRoute(hash){
 const shared=readSharedJob(hash)
 if(shared)return shared
 const match=/^#(radar|jobs|home)\/job\/(.*)$/.exec(hash)
 if(!match)return null
 let url=''
 try{url=decodeURIComponent(match[2])}catch{}
 return {from:match[1],url:url.length<=2048&&employerLink({url})?url:''}
}
function detailLink(job){
 return employerLink(job)?'#'+view()+'/job/'+encodeURIComponent(job.url):''
}
function listing(job){
 const url=detailLink(job)
 if(!url)return ''
 return `<article>${companyLogo(job.employer,job.domain)}
   <div><small>${esc(job.employer)}</small><h3><a href="${esc(url)}">${esc(job.title)}</a></h3>
   <span>${esc(job.location||'Location not listed')}</span></div>
   <div class="meta"><small>First seen ${date(job.discovered)}</small>
   <a href="${esc(url)}" aria-label="View job · ${esc(job.title)} at ${esc(job.employer)}">View job →</a></div></article>`
}

function charts(data,range){
 const top=data.employers.slice(0,7)
 const peak=top[0]?.[1]||1
 const days=new Map(data.days)
 const end=Date.parse(data.updated)
 const series=Array.from({length:range},(_,i)=>{
   const day=new Date(end-(range-1-i)*86400000).toISOString().slice(0,10)
   return [day,days.get(day)||0]
 })
 const max=Math.max(1,...series.map(([,count])=>count))
 const total=series.reduce((sum,[,n])=>sum+n,0)
 return `<div class="charts">
   <section><h2>Most open roles</h2><p>Select an employer to see its jobs.</p>
   ${top.map(([name,n])=>`<button class="rank" data-employer="${esc(name)}"><span>${esc(name)}</span><i><b style="width:${100*n/peak}%"></b></i>${num(n)}</button>`).join('')}</section>
   <section><div class="row"><h2>When jobs first appeared</h2><select id="range" aria-label="Chart period">${[7,14].map(n=>`<option value="${n}" ${range===n?'selected':''}>${n} days</option>`).join('')}</select></div>
   <p>${num(total)} current listings first seen in this period</p>
   <div class="days">${series.map(([d,n])=>`<div title="${date(d)} · ${num(n)}"><strong>${num(n)}</strong><i style="height:${n?Math.max(2,124*n/max):0}px"></i>${d.slice(-2)}</div>`).join('')}</div>
   <small>${date(series[0][0])} to ${date(series.at(-1)[0])} · UTC</small>
   <p>These are discovery dates, not posting dates or hires. New sources can cause spikes. The last day may be incomplete.</p></section>
 </div>`
}

export async function mount(landing,showLanding){
 const host=document.createElement('hs-guest')
 host.hidden=true
 const picker=document.createElement('hs-theme')
 picker.slot='theme'
 host.append(picker)
 const root=host.attachShadow({mode:'open'})
 const $=s=>root.querySelector(s)
 root.innerHTML=`<a class="skip" href="#main">Skip to content</a>
  <header class="mast"><div class="bar">
   <a class="brand" href="#home"><img alt=""><span></span></a>
   <nav class="top" aria-label="Workspace">${topNav}</nav>
   <div class="user"><button id="guide" aria-label="Hissy’s guide">${icon('Guide')}</button><slot name="theme"></slot><a href="/account/">Sign in</a></div>
  </div></header>
  <main tabindex="-1" id="main">
   <section class="welcome">
    <h1>Welcome to <span>HydraStack!</span></h1>
    <p>I’ll show you who’s hiring, why they’re hiring and how to get hired.</p>
    <form id="hero" role="search"><input name="term" maxlength="100" type="search" aria-label="Search jobs or companies" placeholder="Search jobs or companies"><button class="primary">Find jobs</button></form>
    ${welcomeMessage}
   </section>
   <div class="shortcuts"><a href="#insights">${art('city')}Company insights</a>
    ${[['profile','credentials'],['network','coffee'],['tasks','checklist']].map(([key,img])=>`<button data-private="${key}">${art(img)}${personal[key]}</button>`).join('')}</div>
   ${dashboard}
   <div id="guide-tip" role="status" hidden></div>
   <div id="research" hidden></div>
   <div class="intro" hidden><h1>Hiring Radar</h1><div id="radar"></div>
     <button data-regional aria-expanded="false" aria-controls="filters results">Browse regional openings</button>
   </div>
   <form id="filters" role="search" aria-label="Filter openings">
    <label>Role or company<input name="keywords" type="search" maxlength="100" placeholder="e.g. Analyst"></label>
    <label>Location<input name="place" type="search" maxlength="80" placeholder="Orange County & Los Angeles"></label>
    <label>Employer<select name="company"><option value="">All employers</option></select></label>
    <button class="primary">Search</button><button type="reset">Clear</button>
   </form>
   <div id="results" tabindex="-1"></div>
  </main>
  <footer><a href="/account/?view=signup">Create account</a><a href="/demo/">More demos</a><a href="/terms/">Terms and data use</a></footer>
  <dialog aria-labelledby="title"><form method="dialog"><button aria-label="Close">×</button></form><h2 id="title"></h2><p></p>
    <div class="row"><a class="primary" href="/account/">Sign in</a><a href="/account/?view=signup">Create account</a></div></dialog>`
 const css=document.createElement('link')
 css.rel='stylesheet'
 css.href='/hissy/guest/workspace.css'
 const ready=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject})
 root.prepend(css)
 document.body.prepend(host)
 try{await ready}catch(error){host.remove();throw error}
 installLogoFallback(root)
 installMenus(root)
 installJobSharing(root)
 let player,closeDirectory,routeTicket=0,radarController,employer='',selectedBrief='',regional=false
 const research=$('#research')
 function stop(){
   routeTicket++
   radarController?.abort()
   $('#radar').replaceChildren()
   controller?.abort()
   player?.destroy()
   player=null
   research.replaceChildren()
   closeDirectory?.()
   closeDirectory=null
 }
 async function showTabs(insights){
   const ticket=routeTicket
   try{
     const {jobsNav}=await import('../../jobs-nav.mjs')
     if(ticket!==routeTicket)return
     if(insights){
       const {openDirectory}=await import('./insights.mjs')
       if(ticket!==routeTicket)return
       closeDirectory=openDirectory()
     }
     research.innerHTML=jobsNav(insights?'companies':'feed',{saved:true,company:selectedBrief})
     if(insights)selectedBrief=''
   }catch{
     if(ticket===routeTicket)research.innerHTML='<p role="alert">Company insights couldn’t load. <button data-retry>Try again</button></p>'
   }
 }
 const results=$('#results'),form=$('#filters'),fields=form.elements,hero=$('#hero input')
 let page=1,range=7,controller,params={keywords:'',place:'',company:''},directory=[],last
 function paint(data){
   const radar=view()==='radar'
   const pages=Math.max(1,Math.ceil(data.total/size))
   const summary=`<div class="row summary"><div><h2>${num(data.total)} ${data.total===1?'job':'jobs'} · ${num(data.employers.length)} ${data.employers.length===1?'employer':'employers'}</h2>
    <small>Orange County &amp; Los Angeles · Updated ${date(data.updated)} UTC</small></div>
    <button data-reload>Refresh</button></div>`
   results.innerHTML=summary+(data.total?
     (radar&&data.updated?charts(data,range):'')+
     `<div class="jobs">${data.rows.map(listing).join('')}</div>
      <div class="pager"><button data-page="-1" ${page<=1?'disabled':''}>Previous</button>
      <span>Page ${num(page)} of ${num(pages)}</span><button data-page="1" ${page>=pages?'disabled':''}>Next</button></div>`:
     '<section>No openings found. Try another title or location. <button data-reset>Clear filters</button></section>')
 }
 function showHome(data){
   const postings=(data?.rows||[]).map(job=>({job,url:detailLink(job)})).filter(entry=>entry.url)
   player.show(data,postings,date)
   $('#latest').innerHTML=data?`<small>${num(data.total)} jobs · ${num(data.employers.length)} employers</small>`+
     postings.slice(0,4).map(({job,url})=>`<a href="${esc(url)}">${companyLogo(job.employer,job.domain)}<span>${esc(job.title)}<small>${esc(job.employer)} · ${esc(job.location||'Location not listed')}</small></span>→</a>`).join('')+
     '<a href="#jobs">View all jobs →</a>':'<p role="alert">Listings are unavailable. <button data-retry>Try again</button></p>'
 }
 async function openJob({url,from,shared,archive}){
   const {signal}=controller=new AbortController()
   const label={radar:'Hiring Radar',jobs:'Explore jobs',home:'Home'}[from]
   const back=`<a href="#${from}" data-list>‹ Back to ${label}</a>`
   document.title='Job details · HydraStack'
   const original=shared?` <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Check the employer’s posting ↗</a>`:''
   results.innerHTML=back+'<p role="status">Loading job details…</p>'
   results.focus({preventScroll:true})
   try{
     let job=null,html='',follow
     if(archive){
       const [{jobs},reader]=await Promise.all([import('../../data.mjs'),import('./job.mjs')])
       const row=jobs.find(item=>item.id===archive)
       if(row){
         job={id:row.id,archive:true,url:row.url,title:row.title,employer:row.company,
           location:row.city,observed:row.lastChecked,description:row.requirements}
         html=reader.jobPage(job,row.url,date)
       }
     }else if(url){
       const [response,reader]=await Promise.all([
         fetch(projectUrl+'/rest/v1/rpc/hissy_job',{
           method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal,
           headers:{apikey:publicKey,'Content-Type':'application/json'},
           body:JSON.stringify({p_url:url})
         }),import('./job.mjs')
       ])
       if(!response.ok)throw Error()
       job=response.status===204?null:await response.json()
       // Remote and live board matches may not be in the regional catalogue.
       // Only an explicit miss can fall back to the same public posting.
       if(shared&&job===null){
         const board=await fetch('/api/job-posting?url='+encodeURIComponent(url),
           {signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
         if(board.ok)job={...await board.json(),board:true}
         else if(![400,404].includes(board.status))throw Error()
       }
       html=reader.jobPage(job,url,date)
       if(!job?.board)follow=reader.followJob
     }
     if(signal.aborted)return
     const unavailable=shared?'We couldn’t confirm this listing on HydraStack.':'This listing is no longer available.'
     results.innerHTML=back+(html||`<section role="status">${unavailable}${original} <a href="#jobs">Browse current jobs</a></section>`)
     if(html){
       document.title=job.title+' · '+job.employer+' · HydraStack'
       results.querySelector('h1').focus({preventScroll:true})
       if(!follow)return
       follow(results,job,signal)
       // Load the existing released company brief independently of the listing.
       Promise.all([import('./insights.mjs'),import('../../hydra-intel.mjs')]).then(([directory,intel])=>{
         if(signal.aborted)return
         closeDirectory=directory.openDirectory()
         results.querySelector('[data-intel]').innerHTML=intel.hydraIntel(job.employer)
       }).catch(()=>{})
     }
   }catch{
     if(!signal.aborted)results.innerHTML=back+'<section role="alert">We couldn’t load this job. <button data-retry>Try again</button>'+original+'</section>'
   }
 }
 async function load(restore){
   controller?.abort()
   const {signal}=controller=new AbortController()
   last=null
   results.innerHTML='<p role="status">Checking openings…</p>'
   try{
     if(!projectUrl||!publicKey)throw Error()
     const response=await fetch(projectUrl+'/rest/v1/rpc/hissy_openings',{
       method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal,
       headers:{apikey:publicKey,'Content-Type':'application/json'},
       body:JSON.stringify({...params,page_number:page})
     })
     if(!response.ok)throw Error()
     const data=await response.json()
     if(signal.aborted)return
     if(!Array.isArray(data.rows)||!Array.isArray(data.employers)||!Array.isArray(data.days)||!Number.isSafeInteger(data.total))throw Error()
     if(page>1&&!data.rows.length){page=Math.max(1,Math.ceil(data.total/size));return load()}
     if(!params.keywords&&!params.place&&!params.company||!directory.length){
       directory=data.employers.map(([name])=>name).sort((a,b)=>a.localeCompare(b))
       if(params.company&&!directory.includes(params.company))directory.push(params.company)
       fields.company.replaceChildren(new Option('All employers',''),...directory.map(name=>new Option(name,name)))
       fields.company.value=params.company
     }
     if(view()==='home'){showHome(data);if(restore)restorePosition(restore);return}
     last=data
     paint(data)
     if(restore)restorePosition(restore)
   }catch{
     if(!signal.aborted&&view()==='home')return showHome(null)
     if(!signal.aborted)results.innerHTML='<section role="alert">We couldn’t load the listings. <button data-reload>Try again</button></section>'
   }
 }
 async function showEvents(){
   const ticket=routeTicket
   results.innerHTML='<p role="status">Loading events…</p>'
   try{
     const {eventsPage}=await import('./events.mjs')
     if(ticket===routeTicket)results.innerHTML=eventsPage(date)
   }catch{
     if(ticket===routeTicket)results.innerHTML='<p role="alert">Events couldn’t load. <button data-retry>Try again</button></p>'
   }
 }
 async function showRadar(){
   const {signal}=radarController=new AbortController()
   const panel=document.createElement('hs-market')
   panel.className='mr-radar'
   panel.textContent='Preparing Hiring Radar…'
   $('#radar').replaceChildren(panel)
   try{
     const {guestRadar}=await import('../../market-radar.mjs')
     if(!signal.aborted)await guestRadar(panel,employer,signal,name=>{employer=name})
   }catch{
     if(!signal.aborted)panel.innerHTML='<p role="alert">Hiring Radar couldn’t load. <button data-retry>Try again</button></p>'
   }
 }
 // Guest choices use public routes only. Keep the hint for this visit.
 let suggestion
 const openGuide=mountGuide(host,'guest',intent=>{
   const [route,tip,keywords='']={
     explore:['jobs','Search for a skill you enjoyed using in class. Which roles use it every day?'],
     practice:['jobs','Open a job and turn one responsibility into a small project. What could you show in a portfolio?'],
     internship:['jobs','Check the application deadline and start date on the employer’s website.','intern'],
     switch:['jobs','Search for a familiar skill. Try it in an industry you haven’t worked in yet.'],
     graduate:['jobs','Check each role’s experience requirements and shortlist two openings this week.','graduate'],
     sponsorship:['radar','Check the employer’s H-1B history. Past approvals do not guarantee sponsorship for a particular role.'],
     applications:['jobs','Pick a similar job. Does the first example on your CV address its top requirement?'],
     interview:['insights','Pick the employer and turn one recent development into a question about the team.']
   }[intent]
   suggestion={route,tip}
   if(route==='jobs'){params={keywords,place:'',company:''};page=1}
   if(location.hash==='#'+route){render();window.scrollTo(0,0)}
   else location.hash=route
 })
 function render(restore){
   stop()
   const detail=detailRoute(location.hash),route=detail?'job':view(),home=route==='home',radar=route==='radar',insights=route==='insights'
   if(suggestion?.route!==route)suggestion=null
   $('#guide-tip').hidden=!suggestion
   $('#guide-tip').textContent=suggestion?.tip||''
   const standardHome=home&&document.documentElement.dataset.hsTheme!=='hissy'
   host.toggleAttribute('landing',standardHome)
   $('main').hidden=$('footer').hidden=standardHome
   showLanding(standardHome)
   for(const link of root.querySelectorAll('.top a'))link.setAttribute('aria-current',link.hash==='#'+(detail?.from||route)?'page':'false')
   // The Standard landing uses the public header only. No listings or news requests.
   if(standardHome)return
   for(const el of root.querySelectorAll('.welcome,.shortcuts,.dashboard'))el.hidden=!home
   const events=route==='events'
   research.hidden=home||radar||events||!!detail
   if(!radar)regional=false
   else if(restore)regional=true
   results.hidden=home||insights||(radar&&!regional)
   form.hidden=results.hidden||events||!!detail
   results.replaceChildren()
   $('.intro').hidden=!radar
   if(radar){
     $('[data-regional]').setAttribute('aria-expanded',String(regional))
     $('[data-regional]').textContent=regional?'Hide regional openings':'Browse regional openings'
     showRadar()
   }
   document.title=({home:'Home',jobs:'Explore jobs',insights:'Company insights',events:'Events',radar:'Hiring Radar'})[route]+' · HydraStack'
   if(events)return showEvents()
   if(detail)return openJob(detail)
   if(!research.hidden)showTabs(insights)
   if(insights||radar&&!regional)return
   if(home){
     params={keywords:'',place:'',company:''}
     page=1
     $('#latest').textContent='Checking openings…'
     $('.mr-home').hidden=false
     player=guestBriefing($('.mr-home'))
   }
   hero.value=fields.keywords.value=params.keywords
   fields.place.value=params.place
   fields.company.value=params.company
   load(restore)
 }
 function restorePosition(restore){
   const link=Array.from(root.querySelectorAll('a')).find(a=>a.hash===restore.job&&a.matches(restore.selector))
   link?.focus({preventScroll:true})
   window.scrollTo(0,restore.y)
 }
 function search(clear=false){
   page=1
   params=clear?{keywords:'',place:'',company:''}:{keywords:(view()==='home'?hero:fields.keywords).value.trim(),place:fields.place.value.trim(),company:fields.company.value}
   if(view()==='home'){
     params.place=params.company=''
     location.hash='jobs'
     return
   }
   render()
   form.scrollIntoView({block:'start'})
 }
 for(const el of [form,$('#hero')])el.onsubmit=e=>{e.preventDefault();search()}
 form.onreset=e=>{e.preventDefault();search(true)}
 results.onchange=e=>{if(e.target.id==='range'&&last){range=Number(e.target.value);paint(last);$('#range').focus({preventScroll:true})}}
 root.addEventListener('click',e=>{
   const el=e.target.closest('button,a')
   if(!el)return
   const d=el.dataset
   if(el.matches('.skip')){
     e.preventDefault()
     const target=host.hasAttribute('landing')?landing:$('main')
     target.tabIndex=-1
     target.focus()
     return
   }
   if(el.tagName==='A'&&!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&e.button===0){
     if(detailRoute(el.hash)&&!el.target){
       e.preventDefault()
       const selector=el.closest('.meta')?'.meta a':el.closest('h3')?'h3 a':'a'
       history.replaceState({...history.state,hissyList:{page,range,params,y:window.scrollY,job:el.hash,selector}},'')
       history.pushState({hissyJob:true},'',el.hash)
       render()
       window.scrollTo(0,0)
       return
     }
     if('list' in d&&history.state?.hissyJob){
       e.preventDefault()
       history.back()
       return
     }
   }
   if('retry' in d)return render()
   if('regional' in d){
     regional=!regional
     el.setAttribute('aria-expanded',String(regional))
     el.textContent=regional?'Hide regional openings':'Browse regional openings'
     form.hidden=results.hidden=!regional
     if(regional){
       fields.keywords.value=params.keywords
       fields.place.value=params.place
       fields.company.value=params.company
       load()
     }else controller?.abort()
     return
   }
   if(d.action==='radar-company'){
     selectedBrief=d.company
     location.hash='insights'
     return
   }
   if(d.action==='radar-jobs'){
     params={keywords:'',place:'',company:d.company||''}
     if(params.company&&!Array.from(fields.company.options).some(o=>o.value===params.company))fields.company.add(new Option(params.company,params.company))
     location.hash='jobs'
     return
   }
   if(d.tab==='companies'||d.tab==='feed'){
     location.hash=d.tab==='companies'?'insights':'jobs'
     return
   }
   if(d.private==='events'){location.hash='events';return}
   const key=d.private||d.tab
   if(el.id==='guide')return openGuide()
   if(Object.hasOwn(personal,key)){
     $('#title').textContent=personal[key]
     $('dialog p').textContent='Sign in to open your personal workspace. You can browse jobs, Company insights and Hiring Radar without an account.'
     $('dialog').showModal()
   }else if(d.employer){
     fields.company.value=d.employer
     search()
   }else if(d.page){
     page+=Number(d.page)
     load()
     results.focus({preventScroll:true})
     results.scrollIntoView()
   }else if('reload' in d)load()
   else if('reset' in d)search(true)
 })
 window.addEventListener('hashchange',()=>{
   if(host.hidden)return
   if(host.hasAttribute('landing')&&view()==='home'&&!detailRoute(location.hash)){
     if(!location.hash||location.hash==='#home')window.scrollTo(0,0)
     return
   }
   const restore=history.state?.hissyList
   page=restore?.page||1
   if(restore){params=restore.params;range=restore.range}
   $('dialog').close()
   render(restore)
   window.scrollTo(0,0)
 })
 return {picker,show(){
   const hissy=document.documentElement.dataset.hsTheme==='hissy'
   $('.mast').classList.toggle('standard',!hissy)
   $('.brand img').src=hissy?'/hissy/logo.svg':'/logo.svg'
   $('.brand span').textContent=hissy?'HydraStack':'hydrastack'
   $('#guide').setAttribute('aria-label',hissy?'Hissy’s guide':'Workspace guide')
   $('dialog').close()
   render()
   host.hidden=false
 }}
}
