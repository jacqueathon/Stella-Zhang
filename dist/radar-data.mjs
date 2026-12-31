import {projectUrl,publicKey} from './account/config.mjs'

// Always use the anonymous API. Only an exact public directory name or null
// goes to these two RPCs, even when the workspace has a signed-in session.
async function read(signal,endpoint,employer){
 const response=await fetch(projectUrl+'/rest/v1/rpc/'+endpoint,{
   method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal,
   headers:{apikey:publicKey,'Content-Type':'application/json'},
   body:JSON.stringify({p_employer:employer})
 })
 if(!response.ok)throw Error('Employer data unavailable')
 return response.json()
}

export async function readReport(signal,employer){
 const rows=await read(signal,'hissy_company_reports',employer)
 if(!Array.isArray(rows)||employer!==null&&(rows.length>1||rows.some(r=>r?.employer!==employer)))throw Error('Invalid report')
 return rows
}

export async function readTotals(signal,employer){
 const totals=await read(signal,'hissy_radar_totals',employer)
 return totals?.employer===employer?totals:null
}

export function validForecast(forecast,now){
 const {year,as_of,probabilities:p}=forecast||{}
 const stamp=Date.parse(as_of)
 if(!Number.isFinite(stamp)||stamp>now+300000||now-stamp>=72*3600000||
   !Number.isInteger(year)||!Array.isArray(p)||p.length!==4||
   !p.every(n=>Number.isFinite(n)&&n>=0&&n<=1))return false
 return true
}
