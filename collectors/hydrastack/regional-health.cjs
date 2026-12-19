'use strict';
const {setTimeout:delay}=require('node:timers/promises');

// Restrict log text to locally generated labels. Never dump request bodies or credentials.
class SourceError extends Error {}
const transientHTTP=new Set([408,429,500,502,503,504]);
const transientCurl=new Set([6,7,18,28,52,55,56,92]);
async function download(run,url,file,agent,pause=delay){
  const args=['-q','--proto','=https','--compressed','--fail','--silent','--connect-timeout','10',
    '--max-time',file?'120':'25','--max-filesize',file?'180000000':'14000000',
    '-A',agent+'/1.0','--write-out','\n%{http_code}',...(file?['-o',file]:[]),url];
  // Retry only idempotent public reads. Each attempt replaces the output file.
  for(let attempt=1;attempt<=3;attempt++){
    let output,code=0;
    try{output=run('curl',args);}
    catch(error){
      code=Number.isInteger(error.status)?error.status:-1;
      output=String(error.stdout||'');
    }
    const status=Number(output.match(/\n(\d{3})$/)?.[1]||0);
    if(!code && status>=200 && status<300)return output.slice(0,-4);
    const reason=status>=300?'HTTP '+status:'curl exit '+code;
    const retry=status>=300?transientHTTP.has(status):transientCurl.has(code);
    if(!retry || attempt===3)throw new SourceError(reason+' after '+attempt+' attempt(s)');
    console.log('Retrying',new URL(url).hostname,reason);
    await pause((status===429?15000:2000)*attempt);
  }
}

function tracker(db,log=console.log){
  const seen=new Set();
  let live=0,failed=0,warnings=0;
  function warn(name,reason){
    warnings++;
    log('::warning::'+name+' — '+reason+'. Existing data retained.');
  }
  async function source(name,read,kind='live'){
    let rows;
    try{rows=await read();}
    catch(error){
      if(!(error instanceof SourceError) && !(error instanceof SyntaxError) && !error.cmd && !error.cause?.code &&
         !['TimeoutError','AbortError'].includes(error.name)){
        failed++;
        log('::error::'+name+' — unexpected error or database read failure');
        return;
      }
      warn(name,error instanceof SourceError?error.message:'request or parsing failed');
      return;
    }
    if(rows===null){if(kind==='live')live++;log(name,'already current');return;}
    if(!Array.isArray(rows)||rows.length>500){failed++;log('::error::'+name+' — invalid batch');return;}
    if(!rows.length){warn(name,'no usable records');return;}
    const batch=rows.filter(r=>!r.platform || !seen.has(r.platform+r.external_id));
    if(db && batch.length){
      const jobs=!!batch[0].platform;
      try{
        const {error}=await db.from(jobs?'external_job_leads':'employer_signals').upsert(batch,{
          onConflict:jobs?'platform,external_id':'employer_key,source,region,period'});
        if(error)throw error;
      }catch{
        failed++;
        log('::error::'+name+' — database write failed');
        return;
      }
    }
    for(const r of batch)if(r.platform)seen.add(r.platform+r.external_id);
    if(kind==='live')live++;
    log(name,batch.length,db?'saved/refreshed':'preview');
  }
  function finish(){
    if(!live)log('::error::No live employer directory or labour release could be checked');
    const ok=live>0 && !failed;
    log('Regional discovery:',!ok?'FAILED':warnings?'PARTIAL':'OK','| live employer sources:',live,'| warnings:',warnings,'| errors:',failed+Number(!live));
    return ok;
  }
  return {source,warn,finish};
}
module.exports={download,tracker,SourceError};
