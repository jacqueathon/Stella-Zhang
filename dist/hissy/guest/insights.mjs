import {readReport as read} from '../../radar-data.mjs'
import {configureHydraIntel} from '../../hydra-intel.mjs'
import {populate,addForecast} from '../../company-coverage.mjs'
export {category,categories,waveChart} from '../../company-coverage.mjs'

export function guestDirectory(){
 return {
   populate,
   prepare(row,name,buildBrief){
     if(row?.employer!==name)return null
     return addForecast(buildBrief(row.report,name),row.forecast,name)
   }
 }
}

// This document never requests the authenticated directory or the member RPC.
export function openDirectory(){
 configureHydraIntel(read,null,guestDirectory())
 return ()=>configureHydraIntel(null)
}
