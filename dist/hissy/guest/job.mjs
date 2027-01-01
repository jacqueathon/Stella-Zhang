import {escapeHtml as esc} from '../../core.mjs'
import {shareButton} from '../../job-share.mjs'
import {companyLogo} from '../../company-logos.mjs'
import {matchDetails} from '../../job-detail.mjs'
import {postingText} from '../../match-description.mjs'
import {employerFacts,factsCard,dutiesCard,storyCard,prepCard,watchStory} from '../vacancy.mjs'

export function jobPage(job,url,date){
 if(!job||job.url!==url||!job.title||!job.employer)return ''
 const description=typeof job.description==='string'?job.description.trim():''
 const {qualifications}=postingText(description)
 const facts=employerFacts(description,job.title)
 const stamp=job.archive?'Archived listing · Last checked '+date(job.observed):
   job.board?'From the employer’s public job board':'First seen '+date(job.discovered)+' · Last checked '+date(job.observed)+' UTC'
 const plain=job.archive||job.board
 const summary=plain
   ?`<h2>${job.archive?'Archived snapshot':'Job description'}</h2><p class="role-copy">${esc(description||'Check the employer’s posting for the full description.')}</p>`
   :description?storyCard(facts,job.employer):'<p>The employer’s description is unavailable. Check the original posting for requirements.</p>'
 return `<div class="role-page">
   <div class="role-head">
    ${companyLogo(job.employer,job.domain)}
    <div><h1 tabindex="-1">${esc(job.title)}</h1>
     <p><strong>${esc(job.employer)}</strong> · ${esc(job.location||'Location not listed')}</p>
     <small>${esc(stamp)}</small>
    </div>
    <div class="role-actions"><button data-private="saved">Save job</button>
    ${shareButton(job)}
    <a class="primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${job.archive?'Check original posting':'Apply on employer site'} (opens in new tab)">${job.archive?'Check posting':'Apply now'} ↗</a></div>
   </div>
   <div class="role-layout">
    <div data-reading aria-live="polite">${summary}</div>
    <aside>${factsCard(facts)}
     <div class="guest-fit"><img src="/hissy/puzzle.svg" alt=""><h2>How this opportunity fits you</h2>
      <p>Sign in to compare this role with your experience and skills.</p><a href="/account/">Sign in to compare →</a></div>
    </aside>
    <div data-prep hidden></div>
    ${plain?'':dutiesCard(facts)+'<div class="role-folds">'+matchDetails({description,qualifications})+'</div>'}
   </div>
   <div data-intel></div>
 </div>`
}

export function followJob(root,job,signal){
 const slot=root.querySelector('[data-reading]')
 if(!slot||!job.description?.trim())return
 const facts=employerFacts(job.description,job.title)
 let last
 watchStory(job.url,job.description,signal,story=>{
   if(last===story.state||!slot.isConnected)return
   last=story.state
   slot.innerHTML=storyCard(facts,job.employer,story)
   if(story.state==='ready'){
     const prep=root.querySelector('[data-prep]')
     prep.innerHTML=prepCard(story)
     prep.hidden=false
   }
 })
}
