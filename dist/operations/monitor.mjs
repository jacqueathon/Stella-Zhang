const $=id=>document.getElementById(id);
const num=n=>n.toLocaleString('en-US');
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const time=t=>t?new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'}):'None recorded';
const statuses=['ready','active','done','review','stale'];
const groups=[['zal','Queue 7','Job descriptions'],['zal','Queue 7','Headlines'],['zal','Queue 8','Job descriptions'],['zal','Queue 8','Headlines'],['jordan','Trials','General trials'],['jordan','Trials','Personalised trials'],['jordan','Members','Opt-in requests']];
let filter='all',current;
function render(data){
 current=data;
 const count=(key,status,lane,kind)=>data.counts.filter(r=>r.worker===key&&r.status===status&&(!lane||r.lane===lane)&&(!kind||r.kind===kind)).reduce((n,r)=>n+r.n,0);
 $('cards').innerHTML=['zal','jordan'].map(key=>{
  const zal=key==='zal';
  const [ready,active,done,review,stale]=statuses.map(s=>count(key,s));
  const total=ready+active+done+review;
  const pct=total?100*done/total:0;
  const item=data.recent.find(r=>r.state==='leased');
  const text=zal?(item?[item.employer,item.title].filter(Boolean).join(' · '):'No current assignment'):
   active?(count(key,'active','Members')?'Processing an opt-in request':'Processing a networking trial'):
   !data.paired?'Worker access disabled':ready?num(ready)+' cases waiting for a worker':'No pending assignments';
  const note=zal?(item?'Queue '+item.q+' · Claimed '+time(item.changed):'Last draft · '+time(data.lastZal)):
   'Member queue '+(data.gate?'enabled':'disabled')+' · '+num(count(key,'ready','Members'))+' waiting · '+num(data.reports)+' reports';
  const series=Array.from({length:24},(_,i)=>data.hours.find(r=>r.worker===key&&r.ago===23-i)?.n||0);
  const peak=Math.max(1,...series),sum=series.reduce((a,b)=>a+b,0);
  const status=active?'Processing':!zal&&!data.paired?'Disabled':ready?'Waiting':'Idle';
  return `<article class="box worker ${key}">
   <div class="row"><div class="group"><h2>${zal?'Zal 2.0':'Jordan'}</h2><span class="code">${zal?'Jobs / headlines':'Networking AI'}</span></div>
   <span class="badge ${active?'active':''}">${status}</span></div>
   <div class="current"><b>${esc(text)}</b><div class="meta">${esc(note)}</div></div>
   <div class="split"><div><div class="score"><strong>${total?pct.toFixed(1)+'%':'—'}</strong><small>${num(done)} of ${num(total)} drafted</small></div>
    <div class="track"><div style="width:${pct}%"></div></div></div>
    <div><div class="axis"><span>24H · ${num(sum)} DRAFTS</span><span>1H · ${num(series[23])}</span></div>
    <div class="bars" role="img" aria-label="Hourly drafts, oldest first: ${series.join(', ')}">${series.map((n,i)=>'<div class="bar '+(n?'':'empty')+'" style="height:'+100*n/peak+'%" title="'+(24-i)+'–'+(23-i)+' hours ago · '+num(n)+' drafts"></div>').join('')}</div></div></div>
   <div class="metrics">${[ready,active,review,stale].map((n,i)=>'<div><span class="label">'+['READY','ACTIVE','REVIEW / DELAY','STALE'][i]+'</span><b>'+num(n)+'</b></div>').join('')}</div>
   <div class="meta bottom">Latest draft · ${time(zal?data.lastZal:data.lastJordan)}</div></article>`;
 }).join('');
 $('rows').innerHTML=groups.filter(([key])=>filter==='all'||key===filter).map(([key,lane,kind])=>`<tr class="${key==='jordan'?'purple':''}"><td>${key==='zal'?'Zal':'Jordan'}</td><td>${lane}</td><td>${kind}</td>${statuses.map(s=>'<td>'+num(count(key,s,lane,kind))+'</td>').join('')}</tr>`).join('');
 const feed=data.recent.map(r=>({
  key:'zal',time:r.changed,worker:'Zal · Q'+Number(r.q),state:r.state==='leased'?'Active':'Drafted',
  label:[r.employer,r.title].filter(Boolean).join(' · '),model:r.model||'—'
 }));
 // Only aggregate events are available from the networking worker.
 if(data.lastJordan)feed.push({key:'jordan',worker:'Jordan',time:data.lastJordan,state:'Drafted',label:'Networking draft saved',model:'—'});
 if(data.lastReport)feed.push({key:'jordan',worker:'Jordan',time:data.lastReport,state:'Report',label:'Networking report received',model:'—'});
 feed.sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
 const entries=feed.map(r=>`<tr class="${r.key==='jordan'?'purple':r.state==='Active'?'hot':''}"><td>${time(r.time)}</td><td>${esc(r.worker)}</td><td><span class="badge ${r.state==='Active'?'active':''}">${r.state}</span></td><td>${esc(r.label)}</td><td>${esc(r.model)}</td></tr>`).join('');
 $('recent').innerHTML='<table><thead><tr><th>Time</th><th>Worker</th><th>Status</th><th>Assignment or event</th><th>Reported model</th></tr></thead><tbody>'+(entries||'<tr><td colspan="5">No activity recorded</td></tr>')+'</tbody></table>';
 $('content').hidden=false;
}
$('filters').onclick=e=>{
 if(!e.target.dataset.filter||!current)return;
 filter=e.target.dataset.filter;
 for(const b of $('filters').children)b.setAttribute('aria-pressed',String(b===e.target));
 render(current);
};
import {projectUrl,publicKey} from '../account/config.mjs';
import {publicSettings} from '../account/settings.mjs';
let client,version=0;
function clear(message){
 version++;
 current=null;
 $('content').hidden=true;
 for(const id of ['cards','rows','recent'])$(id).replaceChildren();
 $('stamp').textContent=message;
}
async function refresh(){
 if(document.hidden)return;
 const ticket=++version;
 try{
  const {data,error}=await client.rpc('hs_worker_overview').abortSignal(AbortSignal.timeout(12000));
  if(ticket!==version)return;
  if(error||!data)throw Error();
  render(data);
  $('stamp').textContent='Updated '+time(data.at)+' · Every 60s';
 }catch{if(ticket===version)clear('Unavailable. Sign in to Career Atlas with an authorised account and retry.')}
}
try{
 const {url,key}=publicSettings(projectUrl,publicKey);
 client=window.supabase.createClient(url,key,{auth:{detectSessionInUrl:false}});
 client.auth.onAuthStateChange(event=>{
   if(['SIGNED_OUT','SIGNED_IN','INITIAL_SESSION'].includes(event)){
     clear('Checking access…');
     if(event!=='SIGNED_OUT')setTimeout(refresh,0);
     else $('stamp').textContent='Signed out';
   }
 });
 $('refresh').onclick=refresh;
 setInterval(refresh,60000);
 document.addEventListener('visibilitychange',()=>document.hidden?clear('Paused'):refresh());
 window.addEventListener('pagehide',()=>clear('Paused'));
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
}catch{clear('Could not connect. Reload to retry.')}
