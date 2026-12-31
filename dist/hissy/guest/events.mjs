import {researchedEvents,eventSnapshotDate} from '../../event-data.mjs'
import {escapeHtml as esc,safeUrl} from '../../core.mjs'

export function eventsPage(date){
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
 const list=[...researchedEvents].sort((a,b)=>a.date.localeCompare(b.date))
 const upcoming=list.filter(e=>(e.endDate||e.date)>=today)
 const past=list.filter(e=>(e.endDate||e.date)<today).reverse()
 const cards=items=>`<div class="guest-events">${items.map(event=>{
   const link=safeUrl(event.sourceUrl||event.url)
   return `<article>
    <small>${date(event.date)} · ${esc(event.city)} · ${esc(event.format)}</small>
    <h3>${esc(event.title)}</h3>
    <p>${esc(event.description)}</p><small>${esc(event.time)}</small>
    ${link?`<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Event details ↗</a>`:''}
   </article>`
 }).join('')}</div>`
 return `<div class="row intro"><div><h1>Events</h1>
   <p>Researched ${date(eventSnapshotDate)}. Check times and registration with the organiser.</p>
   </div><img src="/hissy/event-calendar.svg" alt=""></div>
   <h2>Upcoming events</h2>
   ${upcoming.length?cards(upcoming):'<p>No upcoming events in this collection.</p>'}
   ${past.length?'<h2>Past events</h2>'+cards(past):''}`
}
