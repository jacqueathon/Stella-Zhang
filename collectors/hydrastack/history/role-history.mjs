// Run with node collectors/hydrastack/history/role-history.mjs archive.json board.json
// Both inputs are arrays of [employer, "YYYY Qn", title] for the frozen 19 Dec 2026 sample.
// One row per deduplicated archive ad, or surviving local board ad with first publication date.
// Never sum the sources. No personal profiles, titles or raw rows are published.
import {matchRole} from '../../../dist/role-outlook.mjs';
import fs from 'node:fs';
const out=Object.create(null);
for(const [source,path] of [['archive',process.argv[2]],['board',process.argv[3]]]){
  for(const [company,period,title] of JSON.parse(fs.readFileSync(path))){
    const id=matchRole(title);
    if(id===-1)continue;
    if(!/^202[3-6] Q[1-4]$/.test(period))throw Error('Unexpected quarter');
    const byRole=out[company.trim().toLowerCase()]??={};
    const quarters=byRole[id]??={};
    const [year,q]=period.split(' Q');
    const bucket=quarters[q]??={};
    const r=bucket[source]??={count:0,years:[]};
    r.count++;
    if(!r.years.includes(year))r.years.push(year);
  }
}
fs.writeFileSync('dist/role-history.json',JSON.stringify(out)+'\n');
