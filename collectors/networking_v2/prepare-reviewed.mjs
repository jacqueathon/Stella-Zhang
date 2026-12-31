// Offline preflight for a private, independently reviewed JSON batch. This
// command cannot fetch, publish or update anything. Never commit its input.
import {readFileSync} from 'node:fs';
import {reviewedContacts} from '../../dist/reviewed-people.mjs';
import {discoverPeople} from '../../dist/network-discovery.mjs';

const fields=['id','kind','name','company','title','topic','event_date','checked_on','source_url','linkedin_url'];
const [file,mode]=process.argv.slice(2);
if(!file || mode && mode!=='--sql')throw Error('Use prepare-reviewed.mjs FILE [--sql]');
const rows=JSON.parse(readFileSync(file,'utf8'));
if(!Array.isArray(rows)||!rows.length||rows.length>400||rows.some(row=>
  !row||Object.keys(row).length!==fields.length||!fields.every(k=>Object.hasOwn(row,k))||
  ![['name',3,100],['company',2,140],['title',2,150],['topic',2,180]].every(([k,min,max])=>
    typeof row[k]==='string' && row[k].length>=min && row[k].length<=max && !/[\x00-\x1f\x7f]/.test(row[k]))
))throw Error('Expected 1–400 reviewed records containing only the required fields.');
const {directory,appearances}=reviewedContacts([],rows);
const shown=discoverPeople(directory,[],undefined,appearances);
if(shown.length!==rows.length||shown.some(p=>!p.profile))throw Error('Resolve expired, ambiguous or invalid attributions before proceeding.');
console.error(JSON.stringify({selfReported:directory.length,interviews:appearances.length,
  employers:new Set(shown.map(p=>p.company)).size,profiles:shown.length}));
if(mode==='--sql'){
  // Encode as hex so no user-supplied characters become part of the SQL syntax.
  // A conflict rejects the batch. No deletes, upserts or automatic re-publications.
  const hex=Buffer.from(JSON.stringify(rows)).toString('hex');
  const table='public.networking_reviewed_profiles', cols=fields.join(',');
  console.log('insert into '+table+' ('+cols+',published) select '+cols+',true from jsonb_populate_recordset(null::'+table+
    ",convert_from(decode('"+hex+"','hex'),'UTF8')::jsonb);");
}
