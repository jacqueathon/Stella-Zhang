// Private input from atlas_metrics.quarter_evidence. One series per employer and source.
import fs from 'node:fs';
import {matchRole} from '../../../dist/role-outlook.mjs';
const rows=JSON.parse(fs.readFileSync(process.argv[2]));
const panel=rows.map(row=>{
  if(!/^\d{4}-(01|04|07|10)-01$/.test(row.quarter)||!row.company_id||!row.source_type)throw Error('Invalid series');
  const roles=row.new_titles.map(matchRole);
  const q=Number(row.quarter.slice(0,4))*4+Math.floor(Number(row.quarter.slice(5,7))/3);
  return {series:row.company_id+'|'+row.source_type,q,covered:row.covered===true,
    roles:roles.filter(r=>r>=0),unclassified:roles.filter(r=>r===-1).length};
});
console.log(JSON.stringify({panel}));
