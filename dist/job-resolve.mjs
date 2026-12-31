// A public board ID is NOT an explore_job_detail ID. Never identify a
// vacancy by title alone. Only the server can release an approved overview.
export function postingIdentity(value){
  try{
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return '';
    const gh=u.pathname.match(/^\/([a-zA-Z0-9_-]+)\/jobs\/(\d+)\/?$/);
    if(gh && ['boards.greenhouse.io','job-boards.greenhouse.io'].includes(u.host)){
      const ids=u.searchParams.getAll('gh_jid');
      if(ids.length>1||ids.length===1&&ids[0]!==gh[2])return '';
      return 'greenhouse:'+gh[1]+':'+gh[2];
    }
    return u.href;
  }catch{return '';}
}
const norm=value=>String(value||'').trim().replace(/\s+/g,' ').toLowerCase();

export async function findListing(job,read,signal){
  const key=postingIdentity(job.url);
  const title=norm(job.title);
  if(!key||!title||!norm(job.company))return null;
  // Only opened cards pay the cost of a bounded catalogue lookup. Do not
  // send a search term from the profile, skills or résumé.
  const params={keywords:job.title.trim().slice(0,100),company:job.company,place:''};
  let page=1;
  for(let request=0;request<3;request++){
    signal.throwIfAborted();
    const {data,error}=await read({...params,page_number:page},signal);
    if(error||!Array.isArray(data?.rows))throw Error('Catalogue unavailable');
    const exact=data.rows.filter(row=>row?.id && postingIdentity(row.url)===key);
    if(exact.length){
      const row=exact[0];
      if(exact.length!==1||norm(row.title)!==title||norm(row.employer)!==norm(job.company))return null;
      return {id:String(row.id),url:row.url,employer:row.employer,title:row.title,observed:row.observed,location:row.location};
    }
    // The employer filter is case-sensitive. A second lookup by title
    // still requires exact employer, posting identity and title on return.
    if(page===1 && params.company && data.total===0 && !data.rows.length){
      params.company='';
      params.keywords=params.keywords.replace(/\s+/g,' ');
      continue;
    }
    if(!data.rows.length || 20*page>=data.total || !Number.isSafeInteger(data.total))break;
    page++;
  }
  return null;
}
