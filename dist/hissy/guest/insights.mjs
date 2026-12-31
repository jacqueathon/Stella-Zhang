import {projectUrl,publicKey} from '../../account/config.mjs'
import {configureHydraIntel} from '../../hydra-intel.mjs'
import {escapeHtml as esc} from '../../core.mjs'

async function read(signal,employer){
 const response=await fetch(projectUrl+'/rest/v1/rpc/hissy_company_reports',{
   method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal,
   headers:{apikey:publicKey,'Content-Type':'application/json'},
   body:JSON.stringify({p_employer:employer})
 })
 if(!response.ok)throw Error('Report unavailable')
 const rows=await response.json()
 if(!Array.isArray(rows)||employer!==null&&(rows.length>1||rows.some(r=>r?.employer!==employer)))throw Error('Invalid report')
 return rows
}

const style=`<style>
 .preview-card{background:#eff5ff;border-radius:16px;padding:20px;margin-top:18px}
 .preview-card h4{font-size:1.25rem;letter-spacing:-.025em}
 .preview-card p{color:#3b5171}
 .odds{background:#ecfaf4;border:0}
 .odds .label{font-weight:800;font-size:13px;color:#16725d;margin-bottom:5px}
 .odds-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-block:15px}
 .odds-grid div{padding:12px;background:#fff;border:1px solid #cbe8df;border-radius:13px}
 .odds-grid b{font-size:1.4rem;display:block;margin:4px 0}
 .odds-grid i{display:block;height:9px;border-radius:6px;background:linear-gradient(to right,#24997c var(--value),#dbefe9 var(--value))}
 @container (max-width:550px){.odds-grid{grid-template-columns:1fr 1fr}.preview-card{padding:14px}}
</style>`

export function waveChart(forecast,employer,now=Date.now()){
 const {year,as_of,probabilities:p}=forecast||{}
 const stamp=Date.parse(as_of)
 if(!Number.isFinite(stamp)||stamp>now+300000||now-stamp>=72*3600000||
   !Number.isInteger(year)||!Array.isArray(p)||p.length!==4||
   !p.every(n=>Number.isFinite(n)&&n>=0&&n<=1))return ''
 const date=new Date(stamp).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
 return style+`<section class="preview-card odds" aria-label="Hiring wave probabilities">
  <div class="label">Experimental · Low confidence · ${date} UTC</div>
  <h4>${esc(employer)} · Hiring wave probability in ${year}</h4>
  <div class="odds-grid">${p.map((value,i)=>{
    const pct=Math.round(value*100)
    return `<div>Q${i+1} <small>${['Jan – Mar','Apr – Jun','Jul – Sep','Oct – Dec'][i]}</small>
      <b>${pct}%</b><i style="--value:${pct}%" aria-hidden="true"></i></div>`
  }).join('')}</div>
  <p>These estimates describe a possible surge in local job adverts across teams. They don’t predict your chances of getting hired. Similar employers can share estimates because the model uses limited posting history.</p>
 </section>`
}

export const categories=['Reports with hiring probabilities','Reports with revenue charts','Hiring probabilities only','More company briefs']

export function category({report,outlook,featured}){
 if(outlook===true)return report===true?0:2
 return featured===true?1:3
}

export function guestDirectory(){
 return {
   populate(select,rows){
     const groups=categories.map(label=>{
       const group=document.createElement('optgroup')
       group.label=label
       return group
     })
     for(const row of rows){
       groups[category(row)].append(new Option(row.employer,row.employer))
     }
     select.replaceChildren(new Option('Choose an employer',''),...groups.filter(group=>group.children.length))
   },
   prepare(row,name,buildBrief){
     if(row?.employer!==name)return null
     const forecast=waveChart(row.forecast,name)
     const report=buildBrief(row.report,name)
     const expires=forecast?Date.parse(row.forecast.as_of)+72*3600000:Infinity
     if(report)return {...report,forecast,cutoff:Math.min(expires,report.at+36*3600000)}
     return forecast?{html:forecast,forecastOnly:true,cutoff:expires}:null
   }
 }
}

// This document never requests the authenticated directory or the member RPC.
export function openDirectory(){
 configureHydraIntel(read,null,guestDirectory())
 return ()=>configureHydraIntel(null)
}
