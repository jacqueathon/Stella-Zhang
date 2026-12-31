import {escapeHtml as esc} from '../../core.mjs'
import {companyLogo} from '../../company-logos.mjs'
import {matchDetails} from '../../job-detail.mjs'
import {postingText} from '../../match-description.mjs'

// The public feed exposes the employer URL, not the private listing ID.
// Match the exact posting, including gh_jid, even for identical job titles.
function overview(description,title){
 const lines=description.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const heading=lines.findIndex(s=>/^(?:about (?:the |this )?(?:role|position|job)|the role|role (?:overview|summary)|job summary|what you[’']ll do):?$/i.test(s))
 const role=lines.find(s=>s.length>title.length+15&&s.toLowerCase().includes(title.toLowerCase()))
 const text=heading>=0&&lines[heading+1]?lines[heading+1]:role||lines.find(s=>s.length>60)||lines[0]||''
 if(text.length<=340)return text
 const cut=text.slice(0,340),end=cut.lastIndexOf('. ')
 return end>120?cut.slice(0,end+1):cut.replace(/\s+\S*$/,'')+'…'
}

export function jobPage(job,url,date){
 if(!job||job.url!==url||!job.title||!job.employer)return ''
 const description=typeof job.description==='string'?job.description.trim():''
 const {qualifications}=postingText(description)
 const intro=overview(description,job.title)
 return `<div class="role-page">
   <div class="role-head">
    ${companyLogo(job.employer,job.domain)}
    <div><h1 tabindex="-1">${esc(job.title)}</h1>
     <p><strong>${esc(job.employer)}</strong> · ${esc(job.location||'Location not listed')}</p>
     <small>First seen ${date(job.discovered)} · Last checked ${date(job.observed)} UTC</small>
    </div>
    <a class="primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Apply on employer site ↗</a>
   </div>
   <div class="role-intro"><div><h2>Role overview</h2>
    <p>${esc(intro||'The employer’s description is unavailable. Check the original posting for requirements.')}</p>
   </div><img src="/hissy/Hissy-Story.svg" alt=""></div>
   ${matchDetails({description,qualifications})}
 </div>`
}
