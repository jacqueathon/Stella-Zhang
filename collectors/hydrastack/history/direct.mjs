// Input: private SELECT company_id,employer,source_type,quarter,covered,new_titles
// FROM atlas_metrics.quarter_evidence. Never commit the private input.
import fs from 'node:fs';
import {matchRole} from '../../../dist/role-outlook.mjs';
import {careerFocuses} from '../../../dist/account/profile.mjs';
const rows=JSON.parse(fs.readFileSync(process.argv[2]));
const panel=[];
for(const row of rows){
 const t=Date.parse(row.quarter);
 if(!Number.isFinite(t)||!Array.isArray(row.new_titles)||!row.company_id||!row.source_type)throw Error('Invalid quarter');
 const matches=row.new_titles.map(matchRole);
 panel.push({series:row.company_id+'|'+row.source_type,name:row.employer,
  q:new Date(t).getUTCFullYear()*4+Math.floor(new Date(t).getUTCMonth()/3),
  covered:row.covered===true&&!matches.includes(-1),unclassified:matches.filter(i=>i<0).length,
  roles:matches.filter(i=>i>=0)});
}
console.log(JSON.stringify({labels:careerFocuses.slice(0,-1),panel}));
