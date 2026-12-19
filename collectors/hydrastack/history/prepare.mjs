// Reproduce from pinned quarterly commits. Only read local snapshot files.
// Usage: node prepare.mjs <cache> <employers.json> > panel.json
import fs from 'node:fs';
import {matchRole} from '../../../dist/role-outlook.mjs';
import {careerFocuses} from '../../../dist/account/profile.mjs';
const [dir,companies]=process.argv.slice(2);
const read=p=>JSON.parse(fs.readFileSync(p));
const local=/\b(Los Angeles|Santa Monica|Long Beach|Hawthorne|Irvine|Costa Mesa|El Segundo|Torrance|Anaheim|Orange|Newport Beach|Pasadena|Culver City|Burbank|Tustin|Santa Ana|Lake Forest),\s*(CA|California)\b/i;
const key=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases=new Map([['anduril','andurilindustries'],['rocketlabusa','rocketlab'],['rocketlabcorporation','rocketlab']]);
const name=s=>aliases.get(key(s))||key(s);
const tracked=Object.fromEntries(read(companies).map(s=>[name(s),s]));
const sources=fs.readFileSync(new URL('snapshots.csv',import.meta.url),'utf8').trim().split(/\r?\n/).slice(1);
const ids=new Set(),links=new Set(),duplicates=new Set(),events=[],cutoffs={};
for(const line of sources){
  const [repo,cut,sha,observed,format,expected]=line.split(',');
  if(format!=='structured'||observed>cut||!/^[0-9a-f]{40}$/.test(sha))throw Error('Check source manifest');
  const q=4*(Number(cut.slice(0,4))-2024)+Math.floor((Number(cut.slice(5,7))-1)/3);
  const rows=read(dir+'/'+sha+'.json');
  if(rows.length!==Number(expected))throw Error('Snapshot row count mismatch');
  (cutoffs[q]??=[]).push(repo);
  for(const x of rows){
    if(!x.title||!x.company_name||!x.date_posted||!x.locations?.some(s=>local.test(s))||!/^https:\/\//.test(x.url))continue;
    const d=new Date(1000*x.date_posted).toISOString().slice(0,10);
    if(d>observed)continue;
    const employer=name(x.company_name);
    const link=new URL(x.url);
    for(const k of [...link.searchParams.keys()])if(/^(utm_|gh_src|ref$)/i.test(k))link.searchParams.delete(k);
    link.hash='';
    const ident=employer+'|'+link.href;
    const pair=employer+'|'+key(x.title)+'|'+d;
    const duplicate=(x.id&&ids.has(x.id))||links.has(ident)||duplicates.has(pair);
    if(x.id)ids.add(x.id);
    links.add(ident);duplicates.add(pair);
    if(!duplicate&&d>=cut.slice(0,4)+'-'+['01','04','07','10'][q%4]+'-01'){
      const role=matchRole(x.title);
      if(role>=0)events.push([employer,role,q]);
    }
  }
}
for(let i=0;i<12;i++)if(new Set(cutoffs[i]).size!==2)throw Error('Missing snapshot');
console.log(JSON.stringify({tracked,labels:careerFocuses.slice(0,-1),events}));
