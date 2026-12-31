import {projectUrl,publicKey} from '../../account/config.mjs'
import {configureHydraIntel} from '../../hydra-intel.mjs'

// This module is only loaded on the signed-out landing document. Use the same
// report renderer as the account, but do not request its employer directory.
export function openDirectory(){
 configureHydraIntel(async (signal,employer)=>{
   if(employer===null)return [{employer:'SpaceX'}]
   if(employer!=='SpaceX')return []
   const response=await fetch(projectUrl+'/rest/v1/rpc/hissy_spacex_report',{
     method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal,
     headers:{apikey:publicKey,'Content-Type':'application/json'},body:'{}'
   })
   if(!response.ok)throw Error('Report unavailable')
   const rows=await response.json()
   if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r?.employer!=='SpaceX'))throw Error('Invalid report')
   return rows
 })
 return ()=>configureHydraIntel(null)
}
