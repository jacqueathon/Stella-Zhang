'use strict';
const {parse}=require('node:module').createRequire(require('node:path').join(__dirname,'v52/package.json'))('csv-parse/sync');
const {place,key}=require('./daily-discovery.cjs');
const repo='JohnBroberg/H-1B_Employer_Data_Hub';
const fields=['New Employment','Continuation','Change with Same Employer','New Concurrent','Change of Employer','Amended'];
const expected=['Line by line','Fiscal Year','Employer (Petitioner) Name','Tax ID','Industry (NAICS) Code',
  'Petitioner City','Petitioner State','Petitioner Zip Code',...fields.flatMap(f=>[f+' Approval',f+' Denial'])];

function aggregate(csv,year){
  const rows=parse(csv,{bom:true,skip_empty_lines:true});
  if(JSON.stringify(rows.shift()?.map(s=>s.trim()))!==JSON.stringify(expected))throw Error('schema');
  const groups=new Map();
  for(const r of rows){
    if(r[1].trim()!==String(year))throw Error('year');
    if(r[6].trim()!=='CA')continue;
    const p=place(r[5].trim()+', CA'),name=r[2].trim().replace(/\s+/g,' ');
    if(!p||!key(name))continue;
    const id=JSON.stringify([name,p.city]);
    const entry=groups.get(id)||[name,key(name),p.city,p.region,0,0,0,0,0];
    const counts=r.slice(8).map(s=>{
      if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s.trim()))throw Error('count');
      const n=Number(s.replaceAll(',',''));
      if(!Number.isSafeInteger(n)||n>10000000)throw Error('range');
      return n;
    });
    entry[4]+=counts[0];
    entry[5]+=counts[2];
    entry[6]+=counts[8];
    counts.forEach((n,i)=>entry[7+i%2]+=n);
    groups.set(id,entry);
  }
  return {entries:[...groups.values()],source_rows:rows.length};
}

async function sync(db,get,warn){
  let revision;
  try{
    revision=JSON.parse(await get('https://api.github.com/repos/'+repo+'/commits/HEAD')).sha;
    if(!/^[a-f0-9]{40}$/.test(revision))throw Error();
  }catch{return warn('H-1B mirror','revision unavailable');}
  // Only import reviewed fiscal years. Store one complete, immutable regional slice per revision.
  for(const fiscal_year of [2024,2025,2026]){
    const label='H-1B FY'+fiscal_year;
    let previous;
    if(db){
      const {data,error}=await db.from('regional_h1b_snapshots').select('revision,regional_rows,source_rows')
        .eq('fiscal_year',fiscal_year).order('imported_at',{ascending:false}).limit(1);
      if(error)throw Error('H-1B database read');
      previous=data[0];
      if(previous?.revision===revision){console.log(label,'already current');continue;}
    }
    const source_url='https://raw.githubusercontent.com/'+repo+'/'+revision+'/data/Employer%20Information%20'+fiscal_year+'.csv';
    let snapshot;
    try{
      snapshot=aggregate(await get(source_url),fiscal_year);
      if(snapshot.source_rows<Math.max(40000,previous?.source_rows||0)||
         snapshot.entries.length<Math.max(1000,previous?.regional_rows||0))throw Error();
    }catch{warn(label,'download, format or coverage check failed');continue;}
    if(db){
      const {error}=await db.from('regional_h1b_snapshots').upsert({fiscal_year,revision,source_url,...snapshot},
        {onConflict:'fiscal_year,revision',ignoreDuplicates:true});
      if(error)throw Error('H-1B database write');
    }
    console.log(label,snapshot.entries.length,db?'stored':'preview');
  }
}
module.exports={aggregate,sync};
