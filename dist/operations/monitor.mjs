const $=id=>document.getElementById(id);
const num=n=>n.toLocaleString('en-US');
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const time=t=>t?new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'}):'None recorded';
const statuses=['ready','active','done','review','stale'];
const groups=[['zal','Queue 7','Job descriptions'],['zal','Queue 7','Headlines'],['zal','Queue 8','Job descriptions'],['zal','Queue 8','Headlines'],['jordan','Trials','General trials'],['jordan','Trials','Personalised trials'],['jordan','Members','Opt-in requests']];
import {rating} from '../role-outlook.mjs';

// Same Pacific Q4 rollover as the Top Companies view.
function forecastYear(data){
 const stamp=Date.parse(data.outlook?.as_of);
 const age=Date.parse(data.checked)-stamp;
 if(!Array.isArray(data.outlook?.rows)||!Number.isFinite(age)||age< -300000||age>72*3600000)
   return Math.max(2027,new Date(data.checked).getUTCFullYear());
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'numeric',year:'numeric'}).formatToParts(stamp);
 const part=k=>Number(parts.find(p=>p.type===k).value);
 return Math.max(2027,part('year')+Number(part('month')>=10));
}
function forecastRows(data,validated){
 const year=forecastYear(data), feed=data.outlook;
 const age=Date.parse(data.checked)-Date.parse(feed?.as_of);
 const fresh=Array.isArray(feed?.rows)&&age>=-300000&&age<=72*3600000;
 const rows=data.targets.map(t=>{
   const quarters=[1,2,3,4].map(q=>{
     if(rating(validated?.[t.name.trim().toLowerCase()]?.[q],year,q)!=='Unrated')return 'Validated';
     const samples=fresh?feed.rows.filter(x=>x.employer===t.name&&x.year===year&&x.quarter===q):[];
     const s=samples.length===1?samples[0]:null;
     if(s&&Number.isSafeInteger(s.samples)&&s.samples>0&&Number.isFinite(s.probability)&&s.probability>=0&&s.probability<=1)return s.validation==='prospective-v1'&&Date.parse(s.issued_at)<=Date.parse(feed.as_of)?'Validated':'Experimental';
     return fresh&&validated?'Missing':'Unknown';
   });
   return {...t,cells:quarters,missing:quarters.filter(x=>x==='Missing').length};
 });
 return rows.sort((a,b)=>b.missing-a.missing||a.dated-b.dated||a.name.localeCompare(b.name));
}

function renderBacklog(data,count){
 const ops=data.backlog;
 const tile=(label,n,note,cls='')=>`<div><span class="label">${label}</span><strong class="${cls}">${n}</strong><p>${note}</p></div>`;
 const companies=ops?.targets?.length?forecastRows(ops,data.validated):[];
 const unknown=companies.some(c=>c.cells.includes('Unknown'));
 const incomplete=companies.filter(c=>c.missing>0).length;
 const missing=companies.reduce((sum,c)=>sum+c.missing,0);
 const known=companies.length&&!unknown;
 const review=count('zal','review');
 $('pending').innerHTML=[
   tile('ZAL · READY',num(count('zal','ready')),'Queue 7 · '+num(count('zal','ready','Queue 7'))+' &nbsp; Queue 8 · '+num(count('zal','ready','Queue 8'))+'<br>'+num(count('zal','ready',null,'Job descriptions'))+' jobs · '+num(count('zal','ready',null,'Headlines'))+' headlines<br>'+num(review)+' in review or delayed','queue'),
   tile('JORDAN · READY',num(count('jordan','ready')),num(count('jordan','ready','Trials'))+' trials · '+num(count('jordan','ready','Members'))+' member requests<br>'+num(count('jordan','review'))+' in review or delayed','network'),
   tile('NEW JOB INPUTS',ops?num(ops.intake.new):'—',ops?'Outside both Zal queues<br>'+num(ops.intake.review)+' similar revisions to review':'Intake unavailable'),
   tile('FORECAST GAPS',known?incomplete+' / '+companies.length:'—',known?'Employers missing at least one estimate<br>'+missing+' missing quarters':'Coverage unavailable')
 ].join('');
 $('checked').textContent=ops?'Intake and forecasts checked '+time(ops.checked):'Intake and forecasts unavailable';
 $('gaps').innerHTML=companies.length?`<p><b>${forecastYear(ops)} hiring waves</b> · ${unknown?'Some estimates could not be checked.':companies.length-incomplete+' employers have all four estimates.'} Experimental estimates are unvalidated. Missing quarters do not imply a zero probability.</p>
 <p>Historical collection · ${ops.files.done} of ${ops.files.total} files processed · ${ops.files.pending} pending. Dated postings and sampled quarters indicate history coverage, not a forecast release date.</p>
 <div class="scroll"><table><thead><tr><th>Employer</th><th>Dated postings</th><th>Quarters sampled</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th></tr></thead><tbody>
 ${companies.map(c=>'<tr><td>'+esc(c.name)+'</td><td>'+num(c.dated)+'</td><td>'+num(c.quarters)+'</td>'+c.cells.map(x=>'<td class="'+(x==='Missing'?'missing':x==='Unknown'?'':'covered')+'">'+x+'</td>').join('')+'</tr>').join('')}
 </tbody></table></div>`:'<p>Coverage could not be checked. Worker counts are still available.</p>';
}

let filter='all',current;
// Save only the visible values for the duration of this refresh.
const values='.badge,.current b,.score strong,.score p,.metrics b,.chart b,.chart small';
function animateUpdate(before){
 const changed=(root,selector,previous)=>{
   const old=[...previous.querySelectorAll(selector)];
   root.querySelectorAll(selector).forEach((el,i)=>{
     if(old[i]&&el.textContent!==old[i].textContent)el.classList.add('changed');
   });
 };
 const bars='.bar,.track div';
 before.cards.forEach((prev,i)=>{
   const next=$('cards').children[i];
   changed(next,values,prev);
   const old=prev.querySelectorAll(bars);
   next.querySelectorAll(bars).forEach((bar,index)=>{
     const prop=bar.classList.contains('bar')?'height':'width';
     const from=old[index]?.style[prop],to=bar.style[prop];
     if(from&&from!==to&&bar.animate)bar.animate([{[prop]:from},{[prop]:to}],{duration:560,easing:'ease-out'});
   });
 });
 changed($('rows'),'td',before.rows);
 const seen=new Set(before.recent.map(row=>row.textContent));
 for(const row of $('recent').children)if(!seen.has(row.textContent))row.classList.add('incoming');
}
function render(data){
 const before=current&&current!==data&&typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: no-preference)').matches
   ?{cards:[...$('cards').children],rows:$('rows').cloneNode(true),recent:[...$('recent').children]}:null;
 current=data;
 const count=(key,status,lane,kind)=>data.counts.filter(r=>r.worker===key&&r.status===status&&(!lane||r.lane===lane)&&(!kind||r.kind===kind)).reduce((n,r)=>n+r.n,0);
 renderBacklog(data,count);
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
  return `<article class="box worker ${key}"><div class="row"><div class="person"><span class="avatar">${zal?'Z':'J'}</span><div><h2>${zal?'Zal 2.0':'Jordan'}</h2><p>${zal?'Jobs & company headlines':'Networking AI'}</p></div></div>
   <span class="badge ${active?'active':''}">${active?'Processing':ready?'Waiting':'Idle'}</span></div>
   <p style="margin-top:16px;min-height:40px">${zal?'Extracts pay, sponsorship terms, skills and duties from job descriptions and summarises company headlines.':'Prepares event notes, conversation questions and supporting evidence. Opt-in requests also include introductions and follow-ups.'}</p>
   <div class="current"><div class="label">${zal?'CURRENT ASSIGNMENT':'NETWORKING QUEUE'}</div><b>${esc(text)}</b><small>${esc(note)}</small></div>
   <div class="score"><strong>${total?pct.toFixed(1)+'%':'—'}</strong><p>${num(done)} of ${num(total)} drafted</p></div>
   <div class="track"><div style="width:${pct}%"></div></div>
   <div class="metrics">${[ready,active,review,stale].map((n,i)=>'<div><small>'+['Ready','Active','Review / delay','Stale'][i]+'</small><b>'+num(n)+'</b></div>').join('')}</div>
   <div class="chart"><div class="row"><b>Drafts in 24 hours</b><b>${num(sum)}</b></div>
   <div class="bars">${series.map((n,i)=>'<div class="bar '+(n?'':'empty')+'" style="height:'+100*n/peak+'%" title="'+(24-i)+'–'+(23-i)+' hours ago · '+num(n)+' drafts"></div>').join('')}${sum?'':'<span>No drafts in this window</span>'}</div>
   <div class="row"><small>24h ago</small><small>Last hour · ${series[23]}</small></div></div>
   <p style="margin-top:14px">Latest draft · ${time(zal?data.lastZal:data.lastJordan)}</p></article>`;
 }).join('');
 $('rows').innerHTML=groups.filter(([key])=>filter==='all'||key===filter).map(([key,lane,kind])=>`<tr class="${key==='jordan'?'purple':''}"><td>${key==='zal'?'Zal':'Jordan'}</td><td>${lane}</td><td>${kind}</td>${statuses.map(s=>'<td>'+num(count(key,s,lane,kind))+'</td>').join('')}</tr>`).join('');
 $('recent').innerHTML=data.recent.map(r=>`<div class="recent"><span class="badge ${r.state==='leased'?'active':''}">${r.state==='leased'?'Active':'Drafted'}</span><b>${esc([r.employer,r.title].filter(Boolean).join(' · '))}</b><small>Q${Number(r.q)} · ${esc(r.model||'Model unreported')}</small><small>${time(r.changed)}</small></div>`).join('')||'<p>No assignments recorded.</p>';
 $('content').hidden=false;
 if(before)animateUpdate(before);
}
$('filters').onclick=e=>{
 if(!e.target.dataset.filter||!current)return;
 filter=e.target.dataset.filter;
 for(const b of $('filters').children)b.setAttribute('aria-pressed',String(b===e.target));
 render(current);
};
import {projectUrl,publicKey} from '../account/config.mjs';
import {publicSettings} from '../account/settings.mjs';
let client,version=0,cache=null;
function clear(message){
 version++;
 cache=null;
 current=null;
 $('coverage').open=false;
 $('content').hidden=true;
 for(const id of ['cards','rows','recent','pending','gaps','checked'])$(id).replaceChildren();
 $('stamp').textContent=message;
}
async function refresh(){
 if(document.hidden)return;
 const ticket=++version;
 try{
  const {data,error}=await client.rpc('hs_worker_overview').abortSignal(AbortSignal.timeout(12000));
  if(ticket!==version)return;
  if(error||!data)throw Error();
  if(!cache||Date.now()>=cache.until){
   try{
    const [extra,validated]=await Promise.all([
     client.rpc('hs_ops_backlog').abortSignal(AbortSignal.timeout(6000)),
     fetch('/company-waves.json',{credentials:'omit',signal:AbortSignal.timeout(6000)})
       .then(r=>r.ok?r.json():null).catch(()=>null)
    ]);
    if(ticket!==version)return;
    if(!extra.error&&extra.data?.intake&&extra.data?.files&&Array.isArray(extra.data?.targets))
     cache={backlog:extra.data,validated,until:Date.now()+300000};
    else cache=null;
   }catch{if(ticket!==version)return;cache=null;}
  }
  render({...data,backlog:cache?.backlog,validated:cache?.validated});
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
 $('refresh').onclick=()=>{cache=null;return refresh()};
 setInterval(refresh,60000);
 document.addEventListener('visibilitychange',()=>document.hidden?clear('Paused'):refresh());
 window.addEventListener('pagehide',()=>clear('Paused'));
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
}catch{clear('Could not connect. Reload to retry.')}
