import {escapeHtml as esc} from '../../core.mjs'
import {mountBriefing,snapshotLabel} from '../../briefing-player.mjs'
import {fetchDailyArticle,labourItems} from '../../labour-briefing.mjs'

const image=name=>`<img src="/hissy/${name}.svg" alt="">`
function group(title,items){
 return `<section class="tools"><h2>${title}</h2>${items.map(([key,pic,label,hint])=>
   `<button data-private="${key}">${image(pic)}<span>${label}${hint?'<small>'+hint+'</small>':''}</span>›</button>`
 ).join('')}</section>`
}
export const dashboard=`<div class="dashboard">
 <hs-market class="mr-home"></hs-market>
 <div class="row"><button data-private="live">My matches</button><a class="primary" href="#jobs"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l7 7"/></svg>Browse jobs</a></div>
 <section class="overview">
  <div class="next"><div>Next step<h2>Explore roles</h2><p>Orange County &amp; Los Angeles</p>
   <button data-private="profile">Edit next step →</button></div>${image('conversation')}</div>
  <div class="stats">Progress
   <div class="row">${['Saved jobs','Applications','Interviews'].map(label=>`<span><b aria-label="Sign in to view">–</b>${label}</span>`).join('')}</div>
   <div class="row"><button data-private="progress">Sign in to view progress →</button>${image('growth')}</div>
  </div>
 </section>
 <div class="panels">
  <div>
   ${group('Career tools',[
     ['tasks','checklist','Plan my next steps','Choose a practice task for a role.'],
     ['paths','case','Explore career paths','Compare roles and the skills they use.'],
     ['network','coffee','Find people','Search by name, company or location.']
   ])}
   ${group('Explore more',[
     ['styles','career-compass','Career Styles'],['events','event-calendar','Upcoming Events'],['network','introductions','People to meet']
   ])}
  </div>
  <section class="latest"><div class="row"><h2>Latest openings</h2><a href="#jobs">Browse jobs →</a></div>
   <div id="latest" aria-live="polite"></div>
  </section>
 </div>
</div>`

// Use the same animated desk, controls and validated news sources as the account.
// This page only reads public listings and labour news, never a customer profile.
export function guestBriefing(root){
 const player=mountBriefing(root)
 const article=fetchDailyArticle()
 let active=true
 return {
   destroy(){active=false;player.destroy()},
   async show(data,postings,date){
     const reports=labourItems(Date.now(),await article)
     if(!active)return
     const stories=postings.slice(0,12-reports.length).map(({job,url})=>
       `<li><div><strong>${esc(job.employer)} listed “${esc(job.title)}”</strong><small>${job.discovered?'HydraStack first spotted this role on '+date(job.discovered)+'. ':''}The posting date is unconfirmed.</small></div>
       <a class="mr-source" data-topic="jobs" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Review role ↗</a></li>`)
     stories.splice(1,0,...reports)
     if(!stories.length){root.hidden=true;return}
     player.show('<ul class="mr-lines">'+stories.join('')+'</ul>',snapshotLabel(false,data?.updated))
   }
 }
}
