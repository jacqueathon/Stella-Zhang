// Share the site's function definitions. No network or credentials needed.
import {readFileSync} from 'node:fs';
import {matchRole} from '../../../dist/role-outlook.mjs';
const rows=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(rows.map(([title,n])=>[matchRole(title),n])));
