import {validForecast} from './radar-data.mjs'
import {escapeHtml as esc} from './core.mjs'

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
 if(!validForecast(forecast,now))return ''
 const {year,as_of,probabilities:p}=forecast
 const stamp=Date.parse(as_of)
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

// Match release metadata by exact name. The authenticated directory stays
// authoritative for full reports. Only public forecast-only entries are added.
export function withCoverage(members,publicRows){
 const available=new Map(publicRows.map(row=>[row.employer,row]))
 const rows=members.map(({employer})=>({...available.get(employer),employer,report:true}))
 const seen=new Set(rows.map(row=>row.employer))
 return rows.concat(publicRows.filter(r=>r.report===false&&r.outlook===true&&!seen.has(r.employer)))
}

export const categories=[
 'Quarterly forecast + revenue chart',
 'Quarterly forecast + company brief',
 'Revenue chart + company brief',
 'Quarterly forecast only',
 'Other company briefs'
]

export function category({report,outlook,featured}){
 if(outlook===true){
   if(report!==true)return 3
   return featured===true?0:1
 }
 return featured===true?2:4
}

export function populate(select,rows){
 const groups=categories.map(()=>document.createElement('optgroup'))
 for(const row of rows)groups[category(row)].append(new Option(row.employer,row.employer))
 groups.forEach((group,i)=>{group.label=categories[i]+' ('+group.children.length+')'})
 select.replaceChildren(new Option('Choose an employer',''),...groups.filter(group=>group.children.length))
}

export function addForecast(report,forecast,name){
 const chart=waveChart(forecast,name)
 const expires=chart?Date.parse(forecast.as_of)+72*3600000:Infinity
 if(report?.html)return {...report,forecast:chart,cutoff:Math.min(expires,report.at+36*3600000)}
 return chart?{html:chart,forecastOnly:true,cutoff:expires}:null
}
