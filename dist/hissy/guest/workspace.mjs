// Keep the guest styles, events and practice data separate from the signed-in app.
import { paths, tabs, companies, roles, fits, tones, people, goals, seed } from './sample.mjs';

export async function mount() {
const host = document.createElement('hs-guest')
host.hidden = true
const picker = document.createElement('hs-theme')
picker.slot = 'theme'
host.append(picker)
const shadow = host.attachShadow({mode:'open'})
shadow.innerHTML = '<a href="#main" class="guest-skip">Skip to content</a><header></header><main id="main" tabindex="-1"></main><footer></footer><dialog aria-labelledby="dialogtitle"></dialog><div id="toast" role="status"></div>'
const style = document.createElement('link')
style.rel = 'stylesheet'
style.href = '/hissy/guest/workspace.css'
const ready = new Promise((resolve,reject)=>{
  style.onload = resolve
  style.onerror = reject
})
shadow.prepend(style)
document.body.append(host)
try { await ready } catch(error) { host.remove(); throw error }
const $=s=>shadow.querySelector(s),key='hydrastack.public-hissy.sample.v1',dialog=$('dialog')
let state = seed()
try {
 const saved = JSON.parse(sessionStorage.getItem(key))
 if (saved && Array.isArray(saved.tasks) && Array.isArray(saved.skills)) state = {...state, ...saved}
} catch { /* Guest browsing also works without storage. */ }
let lastRoute='';
let s=state,timer,filter='',view='',route='',id=0,extra='',query='',queuedSearch='',from='jobs'
function persist(){try{sessionStorage.setItem(key,JSON.stringify(s))}catch{}}
const esc=str=>String(str??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=(n,z=20,fill=false)=>`<svg aria-hidden="true" width="${z}" height="${z}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" fill="${fill?'currentColor':'none'}"><path d="${paths[n]}"/></svg>`
const art=(n,c='',alt='')=>`<img class="${c}" src="/hissy/${n==='hero'?'guest/welcome':n}.svg" alt="${alt}">`
const btn=(a,label,c='link',ic='',alt='')=>`<button type="button" data-do="${a}" class="${c}" ${alt?'aria-label="'+esc(alt)+'" title="'+esc(alt)+'"':''}>${ic?icon(ic,19,ic==='play'||c.includes('marked')):''}${label}</button>`
const go=(r,t,c='link',ic='',a='')=>btn('go:'+r,t,c,ic,a), tag=(t,col='sky')=>`<span class="tag ${col}">${t}</span>`
const logo=i=>`<span class="logo"><svg width="33" height="33" viewBox="0 0 32 32" aria-hidden="true">${companies[i][7]}</svg></span>`
const name=i=>companies[i][0],head=(t,sub='',side='')=>`<div class="spread head"><div><h1>${t}</h1>${sub?'<p>'+sub+'</p>':''}</div>${side}</div>`
const row=(a,b,c='')=>`<div class="spread ${c}">${a}${b}</div>`,actions=(...args)=>'<div class="actions">'+args.join('')+'</div>'
const panel=(title,body,cl='')=>`<section class="panel ${cl}">${title?'<h2>'+title+'</h2>':''}${body}</section>`
const columns=(a,b)=>`<div class="columns"><div class="stack">${a}</div><div class="stack">${b}</div></div>`
const section=(title,sub,pic,links='',tone='sky')=>panel('',`<div><h2>${title}</h2><p>${sub}</p>${links}</div>${art(pic)}`,'feature '+tone)
const subnav=(list,v)=>'<div class="subnav">'+list.map(([a,b])=>go(a,b,v===a?'active':'')).join('')+'</div>'
const day=()=>s.day?'31 Dec 2026':'30 Dec 2026'
const fresh=()=>s.day?[5,0,1,2]:[0,1,2]
const diff=i=>{const a=companies[i][1];return a[4]-a[3]}
const rising=()=>s.following.filter(i=>diff(i)>0)
const rolesFor=i=>roles.flatMap((r,k)=>r[0]===i?[k]:[])
function notify(t){if(dialog.open){dialog.querySelector('.dialognote')?.remove();dialog.insertAdjacentHTML('beforeend','<div role="status" class="dialognote">'+esc(t)+'</div>');return}let el=$('#toast');el.textContent=t;el.classList.add('in');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('in'),2900)}
function openBox(title,body,wide=false){
 dialog.className=wide?'wide':''
 dialog.innerHTML=btn('close','','close','close','Close')+`<h2 id="dialogtitle">${title}</h2>`+body
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
const back=(r,t)=>go(r,t,'back','back')
function nav(){
 let current=({home:0,jobs:1,job:1,radar:2,company:2,network:3,tasks:4,progress:5,profile:-1})[view]
 $('header').innerHTML=`<div class="wrap bar">${go('home',art('logo')+'HydraStack','brand')}<nav>${tabs.map((v,i)=>go(['home','jobs','radar','network','tasks','progress'][i],v,current===i?'active':'',v)).join('')}</nav><div class="user"><slot name="theme"></slot><a class="guest-login" href="/account/">Sign in</a>${btn('alerts','','bell '+(!s.read?'dot':''),'bell','Notifications')}${btn('account','<span class="avatar">AR</span>'+icon('down',17),'account','','Alex Rivera’s menu')}</div></div>`
 $('footer').innerHTML=`<div class="wrap spread"><span>${icon('book',17)} Guest demo · Sample data · ${day()}</span>${actions(btn('profileInfo','About this demo'),'<a class="guest-login" href="/demo/">More demos</a>','<a class="guest-login" href="/account/?view=signup">Create account</a>',btn('reset','Reset demo'))}</div>`
}
function bookmark(i){let saved=s.saved.includes(i);return btn('save:'+i,'','bookmark '+(saved?'marked':''),'save',(saved?'Unsave ':'Save ')+roles[i][1])}
function jobRow(i,full=false){
 const r=roles[i], before=s.saved.includes(i)
 return `<div class="jobrow">${go('job/'+i,logo(r[0])+`<span class="desc"><strong>${r[1]}</strong><small>${name(r[0])} · ${r[2]}${r[3]==="Remote"?"":" · "+r[3]}</small>${full?'<small>'+r[5]+'</small>':''}</span>`+tag(fits[r[4]],tones[r[4]]),'joblink')}${bookmark(i)}</div>`
}
const done=()=>s.tasks.filter(x=>x.done).length
function taskRow(a,i,show=true){return `<div class="task">${btn('tick:'+i,a.done?icon('check',16):'','tick '+(a.done?'checked':''),'',(a.done?'Reopen ':'Complete ')+a.text)}<div class="flex ${a.done?'done':''}">${esc(a.text)}${a.job!=null?go('job/'+a.job,name(roles[a.job][0])+' · '+roles[a.job][1],'smalljob'):''}</div>${show?btn('editTask:'+i,'','bookmark','edit','Edit task'):''}</div>`}
const meter=(a,b)=>`<div class="track"><i style="width:${b?a/b*100:0}%"></i></div>`
const nextSteps=()=>panel('',row('<h2>Your next steps</h2>',go('tasks','All tasks'))+meter(done(),s.tasks.length)+`<small>${done()} of ${s.tasks.length} tasks complete</small>`+s.tasks.map((a,i)=>[a,i]).sort(([a],[b])=>a.done-b.done).slice(0,3).map(([a,i])=>taskRow(a,i,false)).join('')+btn('newTask','Add a task','link','plus'))
function home(){
 let brief=[
 ['case',fresh().length+' new matches','Based on your profile','Review jobs','go:jobs/0/new','lilac'],
 ['growth',rising().length+' hiring signal'+(rising().length===1?'':'s'),'More openings this week','View hiring radar','go:radar/0/signals','mint'],
 ['introductions','4 alumni to meet','From UC Irvine','Explore connections','go:network/0/alumni','sand']]
 return `<section class="hero"><div class="herotext"><h1>Get ahead of the <span>hiring cycle.<svg viewBox="0 0 310 17" aria-hidden="true"><path d="M5 14 Q120 -3 301 9 Q140 4 42 15" stroke="#88adff" fill="#88adff" stroke-linecap="round" stroke-width="3"/></svg></span></h1><p>I’ll show you who’s hiring, why they’re hiring and how to get hired.</p>${actions(btn('start','Find my opportunities','primary','search'),btn('demo:0','60-second demo','secondary','play'))}</div>${art('hero','desk','Hissy at a laptop saying “Hissy here. Let me help you land that job.”')}</section>
 ${s.goal>=0?row('<div><b>'+goals[s.goal][0]+'</b><small>'+goals[s.goal][3]+'</small></div>',actions(btn('goal:'+s.goal,goals[s.goal][1]),btn('start','Change')),'goal'):''}
 ${row('<h2>Your daily briefing</h2>',btn('date','<span class="sample">Demo · </span>'+day()+icon('down',16),'date','calendar'),'briefhead')}
 <div class="brief">${brief.map(([img,title,sub,action,r,colour])=>btn(r,`<span><strong>${title}</strong><small>${sub}</small><b>${action}</b></span>${art(img)}`,colour)).join('')}</div>
 ${columns(panel('',row('<h2>Recommended for you</h2>',go('jobs','View all jobs'))+fresh().map(i=>jobRow(i)).join('')),nextSteps())}
 ${columns(panel('What changed?',updates()),panel('Your progress',stats()+go('progress','View progress')))}
 <div class="subtle">Alternative data isn’t just for Wall Street. Put it to work for your career.</div>`
}
function updates(){return (s.day?btn('go:job/5','New opening at Figma · Marketing Operations Associate','notice','Jobs'):'')+(s.saved.includes(2)?btn('repost','Spotify reposted your saved internship. Compare versions.','notice','calendar'):'')+btn('practice:0','SQL appears in five roles. Practise with a short challenge.','notice','star')+go('radar/0/watch','Check your followed employers','notice','Hiring Radar')}
function stats(){return '<div class="stats">'+[[s.saved.length,'Saved','jobs/0/saved'],[Object.keys(s.applications).length,Object.keys(s.applications).length===1?'Application':'Applications','progress'],[Object.values(s.applications).filter(x=>x==='Interview').length,Object.values(s.applications).filter(x=>x==='Interview').length===1?'Interview':'Interviews','progress']].map(([n,l,r])=>go(r,'<strong>'+n+'</strong>'+l,'stat')).join('')+'</div>'}
function searchBox(placeholder){return `<label class="search">${icon('search')}<input id="query" value="${esc(query)}" aria-label="${placeholder}" placeholder="${placeholder}"></label>`}
function jobs(){
 return head('Jobs','Explore openings and see how your experience fits.',btn('start','Find my opportunities','secondary','search'))+subnav([['jobs','My matches'],['jobs/0/all','Explore jobs'],['jobs/0/saved','Saved jobs ('+s.saved.length+')']],'jobs'+(['all','saved'].includes(extra)?'/0/'+extra:''))+
 `<div class="filters">${searchBox('Search role, company or skill')}<select id="filter" aria-label="Filter by fit or work type">${['All roles','Strong opportunity','Worth exploring','Stretch opportunity','Insufficient information','Remote','Hybrid','On-site','Internship'].map(v=>'<option '+(v===filter?'selected':'')+'>'+v+'</option>').join('')}</select></div>`+
 (extra==='intern'?section('Summer placements','January · Prepare a project example. February · Practise an interview. June · Check the start date and your availability. These dates are illustrative.','flag',btn('add:2','Plan internship prep','secondary')):'')+
 (extra==='alternatives'?section('A shorter route into marketing','These roles accept a class project or equivalent research. Compare them with the engineering role’s production experience requirement.','map',go('job/3','Review the stretch role'),'mint'):'')+
 '<div id="results">'+results()+'</div>'
}
function results(){
 let ids=extra==='saved'?s.saved:extra==='new'?fresh():extra==='alternatives'?[0,1,2]:extra==='all'?[1,0,2,5,3,4]:s.day?[5,0,1,2,3,4]:[0,1,2,3,4]
 if(view==='radar')return radarList()
 ids=ids.filter(i=>{let r=roles[i];return (name(r[0])+' '+r.join(' ')).toLowerCase().includes(query.toLowerCase().trim())&&(!filter||filter==='All roles'||filter===fits[r[4]]||filter===r[3]||filter==='Internship'&&i===2)})
 return panel('',row('<h2>'+ids.length+(extra==='new'?' new':'')+(ids.length===1?' role':' roles')+'</h2>',btn('clear','Show all jobs'))+(ids.map(i=>jobRow(i,true)).join('')||'<p>No roles here yet. Explore all jobs and use the bookmark to save a role.</p>'))
}

const matched=i=>roles[i][5].split('|').filter(k=>s.skills.includes(k))
const skills=i=>actions(...roles[i][5].split('|').map(k=>tag((s.skills.includes(k)?icon('check',16):'')+k,s.skills.includes(k)?'mint':'grey')))
const follow=i=>btn('follow:'+i,s.following.includes(i)?'Following':'Follow company','secondary',s.following.includes(i)?'check':'plus')
const contactFor=i=>people.findIndex(p=>p[4]===roles[i][0])
const details=(t,b)=>'<details><summary>'+t+icon('down',18)+'</summary><div>'+b+'</div></details>'
function job(i){
 let r=roles[i],co=r[0],e=companies[co],person=contactFor(i),saved=s.saved.includes(i)
 let pitch=r[9]
 return back(from,'Back to results')+row(`<div class="identity">${logo(co)}<div><h1>${r[1]}</h1>${actions(go('company/'+co,e[0]),'<span>'+r[2]+'</span>',tag(r[3],'grey'),i===2?tag('Internship','lilac'):tag('Full-time','grey'))}</div></div>`,actions(btn('save:'+i,saved?'Saved':'Save job','secondary '+(saved?'marked':''),'save'),btn('apply:'+i,s.applications[i]?'View application':'Apply now','primary')),'jobhead')+
 columns(
 section(fits[r[4]],pitch,'puzzle',actions(btn('fit:'+i,'Why this fit?','secondary','search'),go(r[4]===2?'jobs/0/alternatives':'jobs',r[4]===2?'Find more accessible alternatives':'Compare similar roles')),tones[r[4]])+
 section(`<span class="eyebrow">${icon('star')} Z2.0ai · Opportunity overview</span>${['What brings a merchant back?','Which clicks turn into customers?','What keeps a listener around?','Get the right lead to the right person','Which menu ideas deserve a trial?','Can the sales team trust the data?'][i]}`,r[7],'Hissy-Research',actions(btn('evidence:'+i,'View evidence','secondary','search'),btn('story:'+i,'Read story','secondary','star')),'sky')+
 panel('How this opportunity fits you',skills(i)+'<p>'+r[6]+'</p><p>'+esc(s.evidence[i]||'Add an example from your experience so you can use it in your interview.')+'</p>'+actions(btn('example:'+i,s.evidence[i]?'Edit my example':'Add my example','secondary','edit'),btn('prompt:'+i,'Fit prompt')),'mint')+
 section('How to approach this role',r[8]+' '+r[10],'map',actions(btn('resume:'+i,'Tailor résumé','secondary'),btn('practice:'+i,'Practise an example')),'sand')+
 panel('Company hiring outlook',details('Hydra Intel · '+name(co)+' · Expand for more',chart(co)+'<p>'+e[4]+'</p>')+actions(go('company/'+co,'Company timeline','secondary'),btn('forecast:'+co,'Hiring forecast')),'lilac')+
 panel('',details('Full job details & sources','<h3>Role overview</h3><p>'+r[7]+' '+r[8]+'</p><p>'+r[2]+' · '+r[3]+' · Pay unspecified</p>'+details('Experience and qualifications',r[6])+details('Full job description','<p>'+r[7]+'</p><p>'+r[8]+' '+r[6]+'</p><p>Tools and topics · '+r[5].split('|').join(', ')+'</p>')+details('Sponsorship and sources',source(i))+'<p>Sample vacancy for this walkthrough. No live listing is connected.</p>')),
 panel('Skills to bring','<p>'+matched(i).length+' of '+r[5].split('|').length+' skills in Alex’s profile</p>'+skills(i)+'<p>'+r[10]+'</p>'+btn('profileSkills','Compare my skills'))+
 panel('Who to talk to',personRow(person,i)+'<p>'+e[5]+'</p>'+actions(btn('message:'+person+':'+i,'Draft a message','secondary','chat'),go('network/'+co+'/company','See contacts'))) +
 panel('Your next steps',stepList(i)+actions(btn('add:'+i,'Add prep task','secondary','plus'),go('tasks','See tasks')))+
 (i===2?section('Reposted vacancy','The requirements changed.','write',btn('repost','Compare versions'),'pink'):'')+
 panel('Before applying',source(i)))
}
function source(i){return '<p>'+(companies[roles[i][0]][6]?'This employer has historical H-1B activity in the sample.':'No sponsorship history is shown in this sample.')+' Sponsorship for this role is unconfirmed. Check directly with the employer.</p><small>'+(i===3?'Based on DoorDash vacancy 8510190 in the 30 December review.':'Illustrative job description for Alex Rivera.')+'</small>'}
function stepList(i){return [['Tailor your résumé','resume:'+i],['Reach out to an alum','message:'+contactFor(i)+':'+i],['Practise your answer','practice:'+i]].map(([t,a],j)=>btn(a,'<span class="num">'+(j+1)+'</span>'+t,'notice')).join('')}
function chart(i){
 const v=companies[i][1],max=Math.max(...v),min=Math.min(...v)
 return '<div class="bars" role="img" aria-label="Weekly active listings, 1 to 29 December">'+v.map((n,j)=>`<div><b>${n}</b><i style="height:${n/max*72}px"></i><small>${1+7*j} Dec</small></div>`).join('')+'</div><small>Weekly active listings · Local sample · December 2026</small>'
}
function radar(){
 return head('Hiring Radar','Follow employers and see how their job adverts change over time.',art('growth','sideart'))+subnav([['radar','Company insights'],['radar/0/rising','Growing this week'],['radar/0/signals','My signals'],['radar/0/watch','Following ('+s.following.length+')'],['radar/0/visa','H-1B history']],'radar'+(extra?'/0/'+extra:''))+
 searchBox('Search company or department')+'<div id="results">'+radarList()+'</div>'
}
function radarList(){
 let ids=companies.map((_,i)=>i).filter(i=>(name(i)+' '+companies[i][3]).toLowerCase().includes(query.toLowerCase().trim())&&(extra==='watch'?s.following.includes(i):extra==='signals'?rising().includes(i):extra==='rising'?diff(i)>0:extra==='visa'?companies[i][6]:true))
 return (extra==='visa'?'<p>Past employer sponsorship does not guarantee support for an individual vacancy. Ask the recruiter about the specific role.</p>':'')+'<div class="grid">'+ids.map(i=>{
 let e=companies[i],n=diff(i)
 return panel('',row('<div class="identity">'+logo(i)+'<h2>'+name(i)+'</h2></div>',follow(i))+actions(tag((n>0?'+':'')+n+' this week',n<0?'pink':n?'mint':'grey'),tag(e[2]+' in '+e[3],'sky'))+chart(i)+'<p>'+e[4]+'</p>'+actions(go('company/'+i,'Company insights','secondary'),go('job/'+rolesFor(i)[0],'View role')))
 }).join('')+'</div>'+(ids.length?'':panel('No employers here yet',go('radar','Browse companies')))+'<p>Illustrative adverts, not confirmed hires. Department counts cover a separate set of tracked postings.</p>'
}
function company(i){
 let e=companies[i],v=e[1],n=diff(i)
 return back('radar','Hiring Radar')+head(e[0],e[3]+' · Company insights',follow(i))+columns(
 panel('Active local job adverts',chart(i)+'<p>On 29 December there were '+v[4]+' active local listings, compared with '+v[3]+' a week earlier. '+(i===0?'Separately, 17 of 110 tracked adverts were in marketing. Those counts have different scopes.':'The department sample includes '+e[2]+' '+e[3].toLowerCase()+' adverts.')+'</p>'+btn('forecast:'+i,'Hiring forecast','secondary','Hiring Radar'))+
 panel('Company timeline',`<h3>29 Dec · Hiring activity</h3><p>${e[4]}</p><h3>22 Dec · Weekly snapshot</h3><p>${v[3]} adverts were active across local teams.</p><h3>1 Dec · Start of sample</h3><p>We tracked ${v[0]} local listings. These changes alone do not explain why any single job opened.</p>`+details('Sources & confidence','The 30 December review supplied DoorDash’s last two local counts and the broader marketing count. All other time series, news examples and team breakdowns illustrate the interface.'))+
 panel('Open roles',rolesFor(i).map(k=>jobRow(k)).join('')),
 section('An interview question',e[5],'coffee',btn('interview:'+i,'Add to tasks','secondary'),'sand')+panel('People to meet',people.map((p,k)=>p[4]===i?personRow(k,rolesFor(i)[0]):'').join('')+go('network/'+i+'/company','View network'))+panel('Sponsorship history',source(rolesFor(i)[0]),'mint'))
}
function personRow(k,j=rolesFor(people[k][4])[0]){
 let a=people[k]
 return btn('person:'+k+':'+j,'<span class="avatar '+tones[k%4]+'">'+a[0].split(' ').map(x=>x[0]).join('')+'</span><span class="desc"><strong>'+a[0]+'</strong><small>'+a[1]+' · '+name(a[4])+'</small></span>'+icon('right',18),'person')
}
function network(){
 let modes=[['network','People to meet'],['network/0/alumni','UC Irvine alumni'],['network/0/saved','Saved contacts'],['network/0/events','Upcoming events'],['network/0/map','My network map']]
 let html=head(extra==='company'?name(id)+' contacts':'Network','Start with people who can answer your next question.',art('coffee','sideart'))+subnav(modes,'network'+(extra?'/0/'+extra:''))
 if(extra==='events')return html+['UC Irvine analytics alumni coffee chat','Marketing portfolio workshop'].map((a,i)=>section(a,['7 January · 4 pm · Irvine. Bring one question for a recent graduate.','14 January · 5 pm · Irvine. Bring one example of a campaign decision.'][i],['coffee','write'][i],btn('event:'+i,s.events.includes(i)?'Saved to tasks':'Save event','secondary',s.events.includes(i)?'check':'calendar'),tones[i])).join('')
 if(extra==='map')return html+panel('Your connections','<p>Alex Rivera · UC Irvine · Marketing analytics</p>'+companies.map((co,i)=>details(co[0]+' · '+people.filter(p=>p[4]===i).length+' connection paths',people.map((p,k)=>p[4]===i?personRow(k):'').join('')+go('company/'+i,'See employer activity'))).join(''))
 let ids=people.map((_,k)=>k).filter(k=>extra==='saved'?s.contacts.includes(k):extra==='company'?people[k][4]===id:extra==='alumni'?k<4:true)
 return html+'<div class="grid">'+ids.map(k=>{let p=people[k],j=rolesFor(p[4])[0];return panel('',personRow(k)+actions(tag(p[2],tones[k%4]),tag(k<4?'UC Irvine':'Industry contact','grey'))+'<p>'+why(k)+'</p><p>“'+p[3]+'”</p>'+actions(btn('message:'+k+':'+j,'Draft message','secondary','chat'),savePerson(k)))}).join('')+'</div>'+(ids.length?'':panel('Save a contact to find them here',go('network','Meet people')))
}
const why=k=>['Maya recently moved from UC Irvine into marketing. She can explain which projects helped in her first interview.','Leo studied at UC Irvine and now works in analytics. Ask how a normal week compares with your coursework.','Ava shares your university and can point you towards the right growth team.','Sam is a fellow UCI graduate who can clarify which requirements are essential.','Jo can explain what a new team member would own.','Taylor can discuss the company’s direction. Start with a recent graduate for practical application advice.'][k]
const savePerson=k=>btn('contact:'+k,s.contacts.includes(k)?'Saved contact':'Save contact','link',s.contacts.includes(k)?'check':'save')

function tasks(){
 return head('My tasks','Keep track of your preparation and follow-ups.',btn('newTask','Add task','primary','plus'))+
 columns(panel('Next steps',meter(done(),s.tasks.length)+'<p>'+done()+' of '+s.tasks.length+' complete</p>'+s.tasks.map((a,i)=>taskRow(a,i)).join('')+(s.tasks.length?'':'<p>Add a task or pick a role to prepare for.</p>'))+panel('Saved drafts',Object.entries(s.drafts).map(([key,d])=>{const [k,j]=key.split(':');return details('Message to '+people[k][0]+' · '+roles[j][1],'<p>'+esc(d)+'</p>'+btn('message:'+key,'Edit draft'))}).join('')||go('network','Draft your first message')),section('Practise a skill','Turn a campaign question into a portfolio example.','checklist',btn('practice:0','Practise SQL','secondary'),'mint')+panel('Track your progress',stats()+go('progress','Open progress')))
}
function progress(){
 return head('Your progress','See what you’ve prepared and what needs a follow-up.',art('flag','sideart'))+
 columns(panel('',stats()+meter(done(),s.tasks.length)+go('tasks',done()+' of '+s.tasks.length+' tasks complete'))+
 panel('Applications',Object.entries(s.applications).map(([k,v])=>jobRow(+k)+actions(tag(v,'mint'),btn('apply:'+k,'Update stage'),btn('followup:'+k,'Plan follow-up'))).join('')||'<p>Try a simulated application on a job page to track it here.</p>'+go('jobs','Browse jobs'))+
 panel('Saved roles',s.saved.map(k=>jobRow(k)).join('')||go('jobs','Explore jobs')),
 section('Skill practice',s.practice.length?s.practice.length+' practice exercises completed.':'Try a short exercise using campaign data.','growth',btn('practice:0','Practise SQL','secondary'),'mint')+
 panel('Your evidence',Object.entries(s.evidence).map(([k,x])=>details(roles[k][1],esc(x))).join('')||'<p>Save an example from a job’s fit section.</p>')+
 panel('Tomorrow’s briefing','<p>See how a new opening changes the sample briefing.</p>'+btn('date','Choose preview day','secondary','calendar'),'lilac'))
}
function profile(){
 return head('Alex Rivera','Sample profile · UC Irvine · MS Business Analytics',art('career-compass','sideart'))+
 columns(panel('Marketing analytics','<p>Graduating in eight months · Orange County and Los Angeles</p><p>Class project · Built a Tableau dashboard from campaign and order data. Used Python and SQL to clean records and compare conversions.</p>'+actions(...s.skills.map(x=>tag(x,'mint')))+btn('profileSkills','Edit sample skills','secondary'))+
 panel('Résumé lab','<p>Practise with sample text only. Your notes stay in this tab.</p><textarea id="note" aria-label="Practice résumé" placeholder="Write a sample project bullet…">'+esc(s.notes)+'</textarea>'+btn('notes','Save sample bullet','primary')),
 section('Career Styles',s.style||'Try an optional career preference question.','puzzle',btn('style','Explore preferences','secondary'),'lilac')+
 panel('Your starting point','<p>'+(goals[s.goal]?.[0]||'No path selected')+'</p>'+btn('start','Choose a path','secondary'))+panel('Guest demo',btn('reset','Reset sample workspace')))
}
function render(){
 let old=view;route=guestRoute();[view,id,extra]=route.split('/');id=Number(id)||0;extra=extra||'';if(!Number.isInteger(id)||id<0||id>=(view==='job'?roles.length:companies.length))id=0
 if(view==='job'&&old&&old!=='job')from=lastRoute||'jobs'
 lastRoute=esc(route)
 nav()
 let content=({__proto__:null,home,jobs,job,radar,company,network,tasks,progress,profile})[view]||home
 $('#main').innerHTML=content(id)
 document.title=(view==='job'?roles[id][1]:$('main h1')?.textContent||'Home')+' · HydraStack'
}
function guestRoute(){
 const route=location.hash.slice(1)
 return /^(home|jobs|job|radar|company|network|tasks|progress|profile)(\/\d+)?(\/[a-z]+)?$/.test(route)?route:'home'
}
function navigate(r){dialog.close();filter='';query='';if(r===location.hash.slice(1)){render();window.scrollTo(0,0)}else location.hash=r}
window.addEventListener('hashchange',()=>{if(host.hidden)return;dialog.close();filter='';query=queuedSearch;queuedSearch='';render();window.scrollTo(0,0)})
function refresh(text){persist();let y=scrollY;render();window.scrollTo(0,y);if(text)notify(text)}
function toggle(a,i){if(a.includes(i))a.splice(a.indexOf(i),1);else a.push(i)}
function add(text,job=null){
 if(!s.tasks.some(a=>a.text===text&&a.job===job))s.tasks.push({text,job,done:false})
 persist()
}
const field=(txt='',placeholder='Write a practice example…')=>`<textarea id="input" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}">${esc(txt)}</textarea>`
const demoTitles=['Meet Alex Rivera','See a hiring signal','Check the fit','Find someone to ask','Take one next step']
function demo(k){
 let bodies=[
 '<p>Alex is studying business analytics at UC Irvine and graduates in eight months. The goal is a marketing analytics job near Los Angeles.</p>'+actions(...s.skills.slice(0,4).map(x=>tag(x,'mint')))+'<p>Let’s find an employer where Alex’s class project could start a conversation.</p>',
 '<p>DoorDash had 103 active local listings on 29 December, up from 102 a week earlier. That small increase is worth investigating, but it says little about new headcount.</p>'+chart(0)+'<p>Which role could use Alex’s campaign analysis?</p>',
 '<h3>DoorDash · Marketing Operations Analyst</h3>'+tag('Strong opportunity','mint')+'<p>The role accepts university projects. Alex’s dashboard connects campaign clicks to customer orders.</p>'+skills(0)+'<p>The GTM Engineer role, by comparison, asks for five years of experience. Start with the analyst role.</p>',
 '<h3>Maya Chen · Marketing Analyst</h3><p>A recent UC Irvine graduate can explain which project examples helped her get an interview.</p><blockquote>'+esc(message(0,0))+'</blockquote><small>This is a practice draft. No message will be sent.</small>',
 '<p>Save the analyst role, Maya’s contact and a draft. Add one task to Alex’s plan and track it on the Tasks page.</p><blockquote>Compare repeat orders for two merchant groups.</blockquote><p>Tick it off when you’re ready, then check Progress.</p>']
 openBox(demoTitles[k],'<div class="demo">'+row(tag('60-second demo · '+(k+1)+' of 5','lilac'),art(['career-compass','growth','puzzle','coffee','flag'][k]))+meter(k+1,5)+bodies[k]+actions(k?btn('demo:'+(k-1),'Back','secondary'):'',btn(k===4?'demoEnd':'demo:'+(k+1),k===4?'Save plan and view tasks':demoTitles[k+1],'primary'))+'</div>')
}
function message(k,j){
 let p=people[k]
 return 'Hi '+p[0].split(' ')[0]+', I’m Alex, '+(k<4?'a UC Irvine student':'an analytics student at UC Irvine')+' exploring the '+roles[j][1]+' role at '+name(p[4])+'. I’ve been working on a campaign dashboard. '+p[3]
}
function goal(i){
 s.goal=i;refresh()
 if(i===2)return navigate('jobs/0/intern')
 if(i===3)return navigate('jobs')
 if(i===4)return navigate('radar/0/visa')
 if(i===6)return openBox('Review your application','<p>Compare your evidence with the essential requirements. The DoorDash engineering role asks for two years of production automation. A campaign dashboard alone won’t show that.</p>'+actions(go('job/3','Check the role','secondary'),go('jobs/0/alternatives','Compare alternatives','primary')))
 if(i===7)return openBox('Prepare for an interview','<p>Pick an employer to research, then add an interview question to Tasks.</p>'+companies.map((a,k)=>go('company/'+k,logo(k)+a[0],'notice')).join(''))
 if(i===1)return openBox('Pick a project to practise','<p>Prepare evidence you can use for a marketing role.</p>'+actions(btn('practice:0','SQL · Compare conversions','secondary'),btn('practice:2','Research · Design an A/B test','secondary')))
 openBox('Which skill would you like to use?','<p>Pick one to see sample roles that ask for it.</p>'+actions(...['SQL','Python','Research','Excel','Tableau','Campaigns'].map(x=>btn('skillSearch:'+x,x,'secondary'))))
}
function perform(cmd){
 let [a,key1,key2]=cmd.split(':'),i=Number(key1),j=Number(key2),r=roles[i],p=people[i],co=companies[i],inp=$('#input')?.value.trim(),ok=(text)=>{dialog.close();refresh(text)},added=(text,k)=>{add(text,k);ok('Task saved to your plan')},ins=(list,k)=>{if(!list.includes(k))list.push(k)}
 switch(a){
 case 'go':return navigate(key1)
 case 'close':return dialog.close()
 case 'start':return openBox('What brings you here today?','<p>Choose one starting point. You can switch at any time.</p><div class="grid choices">'+goals.map(([t,b,p],k)=>btn('goal:'+k,art(p)+'<span>'+t+'<small>'+b+'</small></span>','choice')).join('')+'</div>'+go('jobs','Skip and explore all matches'),true)
 case 'goal':return goal(i)
 case 'skillSearch':dialog.close();if(route==='jobs/0/all'){query=key1;filter='';render()}else{queuedSearch=key1;navigate('jobs/0/all')}return
 case 'demo':return demo(i)
 case 'demoEnd':ins(s.saved,0);ins(s.contacts,0);s.drafts['0:0']??=message(0,0);add(roles[0][8],0);navigate('tasks');return notify('Alex’s plan is saved')
 case 'account':return openBox('Alex Rivera','<p>Sample student · UC Irvine</p>'+go('profile','My profile & résumé lab','notice','edit')+btn('start','Choose starting point','notice','star')+btn('demo:0','60-second demo','notice','play')+btn('date','Change preview day','notice','calendar')+btn('reset','Reset demo','notice','clock'))
 case 'alerts':s.read=true;refresh();return openBox('Your updates',updates())
 case 'date':return openBox('Choose a sample day','<p>Jump forward to see a new match land in your briefing.</p>'+['30 Dec 2026 · First visit','31 Dec 2026 · Next day'].map((t,k)=>btn('day:'+k,t,'notice',s.day===k?'check':'calendar')).join(''))
 case 'day':s.day=i;s.read=false;persist();navigate('home');return
 case 'profileInfo':return openBox('About this demo','<p>Explore as Alex Rivera. People, jobs, forecasts and activities are illustrative. The DoorDash engineering example is based on the December review.</p><p>Practice changes stay in this tab until you close it. No real applications, messages, uploads, live searches or automated jobs are sent.</p>'+actions(go('profile','Sample profile','secondary'),btn('reset','Reset demo')))
 case 'reset':return openBox('Reset the sample workspace?','<p>This clears your local practice drafts, tasks and choices and restores Alex’s original sample profile.</p>'+actions(btn('confirmReset','Reset demo','primary'),btn('close','Cancel','secondary')))
 case 'confirmReset':s=seed();persist();navigate('home');return notify('Sample workspace restored')
 case 'save':toggle(s.saved,i);return refresh(s.saved.includes(i)?'Saved to Jobs':'Removed from saved jobs')
 case 'follow':toggle(s.following,i);return refresh(s.following.includes(i)?'Added to your briefing':'Company unfollowed')
 case 'clear':return navigate('jobs/0/all')
 case 'repost':return openBox('What changed at Spotify?','<h3>22 December</h3><p>Compare listener retention across two sign-up messages.</p><h3>29 December · Repost</h3><p>The role now asks you to prepare an A/B test with a success measure. A repost does not confirm a second opening.</p>'+actions(go('job/2','View internship','primary'),btn('practice:2','Practise the test','secondary')))
 case 'fit':return openBox(fits[r[4]],'<p>'+r[9]+'</p>'+skills(i)+'<h3>What the role asks for</h3><p>'+r[6]+'</p><small>The assessment compares Alex’s sample project and experience with the requirements. Unlisted skills need checking. It does not predict an offer.</small>'+actions(btn('example:'+i,'Add evidence','primary'),go('jobs/0/alternatives','Compare alternatives')))
 case 'evidence':return openBox('What supports this story?','<h3>Job requirements</h3><p>'+r[6]+'</p><h3>Company context</h3><p>'+companies[r[0]][4]+' This is a possible explanation, not a confirmed reason for hiring.</p>'+source(i)+go('company/'+r[0],'Company timeline','secondary'))
 case 'story':return openBox('Inside the role',art('Hissy-Story','smallart')+'<p>'+r[7]+'</p><h3>Likely day-to-day work</h3><p>'+r[8]+'</p><h3>Where you may take the lead</h3><p>'+companies[r[0]][5]+' Use the answer to propose a small test.</p><h3>Evidence to strengthen</h3><p>'+r[10]+'</p>'+btn('add:'+i,'Add to my plan','primary'))
 case 'prompt':return openBox('Try this fit prompt','<p>“I’m considering the '+r[1]+' role. Which parts of my project show I can do this work? What would I still need to demonstrate?”</p><p>'+r[10]+'</p>'+btn('example:'+i,'Write my example','secondary'))
 case 'resume':case 'example':return openBox(a==='resume'?'Tailor your résumé':'Your preparation example','<p>'+r[10]+'</p><small>Use a sample action, the tool you used and a result you can verify. Keep personal details out of this demo.</small>'+field(s.evidence[i]||s.notes)+btn('evidenceSave:'+i,'Save example','primary'))
 case 'evidenceSave':if(!inp)return notify('Add an example first');s.evidence[i]=inp;return ok('Example saved to Progress')
 case 'profileSkills':return openBox('Alex’s sample skills','<p>Update the skill overlap across all jobs. Changing tags does not change Alex’s work history.</p>'+actions(...[...new Set(roles.flatMap(r=>r[5].split('|')))].map(k=>btn('toggleSkill:'+k,k,s.skills.includes(k)?'primary':'secondary',s.skills.includes(k)?'check':'')))+btn('close','Done','secondary'))
 case 'toggleSkill':toggle(s.skills,key1);refresh();return perform('profileSkills')
 case 'notes':s.notes=$('#note').value.trim();return refresh('Sample résumé updated')
 case 'style':return openBox('What do you enjoy most?','<p>Pick a preference for your next project.</p>'+['Analysing numbers','Understanding customers','Organising a launch'].map((t,k)=>btn('stylePick:'+k,t,'notice','star')).join(''))
 case 'stylePick':s.style=['Analytical · Try a conversion dashboard.','Curious · Compare feedback from two customer groups.','Organised · Map a product launch.'][i];return ok('Preference saved')
 case 'forecast':return openBox('Experimental hiring forecast',art('Hissy-Orb-Maybe','smallart')+'<h3>'+name(i)+'</h3><p>Illustrative scenario for 2027 based on a short December window. Confidence is low.</p>'+['Q1 · '+(diff(i)>0?'More adverts possible':'Broadly steady'),'Q2 · Seasonal demand may lift activity','Q3 · Activity may level off','Q4 · Fewer adverts possible'].map(t=>'<p>'+t+'</p>').join('')+'<small>We need multiple years to establish a seasonal pattern. These scenarios say nothing about your chances of receiving an offer.</small>')
 case 'interview':return added(co[5],rolesFor(i)[0])
 case 'apply':return openBox('Simulate an application','<p>'+r[1]+' · '+name(r[0])+'</p><p>Try the application tracker. Nothing will be submitted to the employer.</p>'+actions(...['Applied','Interview','Offer','Closed'].map(v=>btn('stage:'+i+':'+v,v,(s.applications[i]||'Applied')===v?'primary':'secondary')))+go('progress','Open progress'))
 case 'stage':s.applications[i]=key2;persist();navigate('progress');return notify('Sample stage updated')
 case 'followup':return added('Follow up with '+name(r[0])+' about my application',i)

 case 'person':return openBox(p[0],'<p>'+p[1]+' · '+name(p[4])+'</p>'+tag(p[2],'lilac')+'<p>'+why(i)+'</p><blockquote>'+p[3]+'</blockquote>'+actions(btn('message:'+i+':'+j,'Draft a message','primary'),savePerson(i)))
 case 'contact':toggle(s.contacts,i);return ok(s.contacts.includes(i)?'Contact saved':'Contact removed')
 case 'message':return openBox('Message '+p[0],'<p>'+why(i)+'</p><small>Practice only. Nothing is sent.</small>'+field(s.drafts[i+':'+j]||message(i,j),'Message draft')+actions(btn('draft:'+i+':'+j,'Save draft & task','primary'),btn('copy','Copy','secondary','copy')))
 case 'copy':if(!navigator.clipboard){$('#input').select();return notify('Select Copy to copy your draft')}navigator.clipboard.writeText($('#input').value).then(()=>notify('Copied draft')).catch(()=>{$('#input').select();notify('Select Copy to copy your draft')});return
 case 'draft':if(!inp)return notify('Write a practice message first');s.drafts[i+':'+j]=inp;ins(s.contacts,i);return added('Review my draft to '+p[0],j)
 case 'event':if(s.events.includes(i))return navigate('tasks');s.events.push(i);return added(i?'14 Jan · Marketing portfolio workshop':'7 Jan · Alumni coffee chat')
 case 'tick':s.tasks[i].done=!s.tasks[i].done;return refresh(s.tasks[i].done?'Task completed':'Task reopened')
 case 'editTask':case 'newTask':return openBox(a==='editTask'?'Edit task':'What’s your next step?',field(s.tasks[i]?.text,'Task description')+actions(btn('taskSave:'+i,'Save task','primary'),s.tasks[i]?btn('remove:'+i,'Remove task'):''))
 case 'taskSave':if(!inp)return notify('Enter a task first');if(s.tasks[i])s.tasks[i].text=inp;else add(inp);return ok('Task saved')
 case 'remove':s.tasks.splice(i,1);return ok('Task removed')
 case 'add':return added(r[8],i)
 case 'practice':return openBox(i===0?'Practise SQL':i===2?'Design a test':'Practise your answer',i===0?'<p>A campaign had 1,000 clicks and 87 orders. Which expression gives the percentage of clicks that converted?</p>'+['100.0 * orders / clicks','clicks / orders','orders + clicks'].map((v,k)=>btn('answer:'+k,v,'notice','book')).join(''):'<p>'+r[10]+'</p>'+field(s.evidence[i],'Describe your approach')+btn('complete:'+i,'Save practice','primary'))
 case 'answer':if(i)return notify('Try dividing orders by clicks, then multiplying by 100.');ins(s.practice,0);refresh();return openBox('Exactly. 8.7% converted.','<p>87 orders divided by 1,000 clicks, multiplied by 100. You could compare this with last week before making a budget decision.</p>'+go('progress','See progress','primary'))
 case 'complete':if(!inp)return notify('Write an example first');ins(s.practice,i);s.evidence[i]=inp;return ok('Practice saved to Progress')
 }
}
shadow.addEventListener('click',e=>{if(e.target.closest('.guest-skip')){e.preventDefault();$('#main').focus();return}const b=e.target.closest('[data-do]');if(b)perform(b.dataset.do);else if(e.target===dialog){let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}})
shadow.addEventListener('input',e=>{if(e.target.id==='query'){query=e.target.value;$('#results').innerHTML=results()}})
shadow.addEventListener('change',e=>{if(e.target.id==='filter'){filter=e.target.value;$('#results').innerHTML=results()}})

return {
  picker,
  show(enabled) {
    if (enabled) render()
    else dialog.close()
    host.hidden = !enabled
  }
}
}
