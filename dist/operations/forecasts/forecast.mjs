import {renderSupplement} from './supplement.mjs';
import {renderRecovery} from './recovery.mjs';
import {renderBacktest} from './backtest.mjs';
import {renderStudy} from './study.mjs';
import {coverage} from './coverage.mjs';
import {requestStatus,probabilityText,build,steps,levels,labels,period,matches,failure} from './model.mjs';
import {renderLedger} from './ledger.mjs';
import {projectUrl,publicKey} from '../../account/config.mjs';
import {publicSettings} from '../../account/settings.mjs';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const time=t=>t?new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC':'No run recorded';
const criteria=['company','level','source','stage'];
let rows=[],expanded='',running=false;
function options(id,all,list){
 const el=$(id),before=el.value;
 el.replaceChildren(new Option(all,''),...Object.entries(list).map(([key,label])=>new Option(label,key)));
 el.value=Object.hasOwn(list,before)?before:'';
}
function counts(obj){
 return Object.entries(obj).map(([name,n])=>esc(name)+' ('+n+')').join(' · ')||'None recorded';
}
function historyGrid(years){
 if(!years.length)return '<p>Quarterly history unavailable.</p>';
 return '<section class="history-grid" aria-label="Three years of eligible postings"><strong>Eligible postings by quarter</strong>'+
 '<table><thead><tr><th>Year</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th></tr></thead><tbody>'+
 years.map(y=>'<tr><th scope="row">'+y.year+'</th>'+y.quarters.map(x=>
  '<td class="'+(x.ads?'present':'empty')+'">'+(x.ads===null?'—':esc(x.ads||'·'))+(x.current?'*':'')+'</td>').join('')+'</tr>').join('')+
 '</tbody></table><small>· No qualifying record found &nbsp; * Quarter in progress &nbsp; — Future quarter</small>'+
 '<small>Gaps can reflect limited sources. They do not establish that hiring stopped.</small></section>';
}
function detail(c){
 return '<tr class="detail"><td colspan="7">'+c.reasons.map(s=>'<p>'+esc(s)+'</p>').join('')+
 '<div class="quarters">'+c.periods.map(x=>'<div><b>'+period(x.q)+'</b><small>'+(x.ads??0)+' eligible · '+(x.staged??0)+' in model</small>'+
 (x.changed?'Changed':x.ads?'Included':'Missing')+'</div>').join('')+'</div>'+
 historyGrid(c.years)+
 '<p><strong>Collected history</strong> · '+c.records+' records, '+c.dated+' dated · '+counts(c.archives)+'</p>'+
 '<p><strong>Eligible history</strong> · '+counts(c.sources)+' · Latest posting '+esc(c.last_eligible||'unknown')+'</p>'+
 '<p>Eligible counts cover the full evidence window. The model combines sources, removes duplicates and uses dated local professional roles. Internships and the current incomplete quarter cannot fill gaps.</p></td></tr>';
}
function list(){
 const filters=Object.fromEntries(criteria.map(k=>[k,$(k).value]));
 const shown=rows.filter(c=>matches(c,filters));
 $('total').textContent=shown.length+' of '+rows.length+' employers';
 $('companies').innerHTML=shown.map(c=>{
  const open=c.name===expanded;
  const tone=({published:'good',process:'wait',ready:'wait',check:'issue',partial:'warn'})[c.stage]||'';
  return '<tr><td><button class="company" data-id="'+rows.indexOf(c)+'" aria-expanded="'+open+'">'+esc(c.name)+'</button></td>'+
   '<td><span class="range" aria-hidden="true">'+c.periods.map(x=>'<i class="'+(x.ads?'filled':'')+'"></i>').join('')+'</span><small>'+c.periods.filter(x=>x.ads).length+'/4 quarters</small></td>'+
   '<td><span class="pill '+tone+'">'+labels[c.stage]+'</span>'+(c.changed&&c.stage!=='process'?'<small>Changes pending</small>':'')+'</td>'+
   c.quarters.map(x=>'<td><b class="'+(x.level==='validated'?'valid':x.level)+'">'+probabilityText(x.p)+'</b><small>'+levels[x.level]+(x.samples?' · n='+x.samples:'')+'</small></td>').join('')+
   '</tr>'+(open?detail(c):'');
 }).join('')||'<tr><td colspan="7">No companies match these filters. Try Clear.</td></tr>';
}
$('criteria').onchange=list;
$('criteria').onreset=()=>setTimeout(list,0);
$('companies').onclick=e=>{
 const id=e.target.closest('[data-id]')?.dataset.id;
 if(id==null)return;
 expanded=expanded===rows[id].name?'':rows[id].name;
 list();
 $('companies').querySelector('[data-id="'+id+'"]').focus({preventScroll:true});
};
for(const button of document.querySelectorAll('[data-tab]'))button.onclick=()=>{
 for(const b of document.querySelectorAll('[data-tab]')){
  b.setAttribute('aria-pressed',String(b===button));
  $(b.dataset.tab).hidden=b!==button;
 }
};
function table(head,body){
 return '<div class="scroll"><table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
 body.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function recovery(a){
 if(!a)return '<p>Archive status unavailable.</p>';
 const providers={commit:'GitHub revisions',github:'GitHub listings',wayback:'Wayback Machine',commoncrawl:'Common Crawl'};
 const warnings=[];
 if(a.space>335000000)warnings.push('Archive requests paused for storage.');
 if(a.space>340000000)warnings.push('Preservation stopped. Review capacity.');
 if(a.recent_failures)warnings.push(a.recent_failures+' failed archive runs in 24 hours.');
 return '<h2>Five-year recovery · priority employers</h2>'+
 '<p>Dated ads include all locations and role types. Counts are deduplicated by source identifier or URL and may still include reposts. References and captured pages are leads only. A zero means no evidence recovered yet.</p>'+
 table(['Year','Dated ads','Employers','GitHub references','Web captures'],a.years.map(y=>[y.year,y.dated,y.employers,y.references,y.pages]))+
 '<h3>Archive requests</h3>'+
 table(['Source','Requests','Result'],a.tasks.map(t=>[providers[t.provider]||t.provider,t.n,requestStatus(t.status)]))+
 '<h3>Collection-wide preservation</h3><p>'+a.saved.toLocaleString('en-GB')+' saved versions · Last snapshot '+time(a.last)+' · Every 30 minutes</p>'+
 (warnings.length?'<p class="strip warn">'+esc(warnings.join(' '))+'</p>':'')+
 '<p>Historical source records · '+counts(a.datasets||{})+'</p>'+
 '<p>Separate signals · UCI fairs '+(a.signals?.uci_fair??0)+' · Merage '+(a.signals?.uci_merage??0)+' · Labour applications '+(a.signals?.dol_lca??0)+'</p>'+
 '<p>Lightcast · '+(a.lightcast?a.lightcast+' licensed aggregate rows':'No licensed export imported')+'</p>'+
 coverage(a.coverage,table)+
 '<section id="market-summary">Checking external indicators…</section>'+
 '<details><summary>Explore historical hiring signals</summary><section id="study-panel">Loading comparisons…</section></details>'+
 '<details><summary>Compare hiring prediction models</summary><section id="backtest-panel">Loading backtest…</section></details>'+
 '<details><summary>Targeted recovery and hiring waves</summary><section id="recovery-panel">Loading research…</section></details>'+
 '<details><summary>Additional historical evidence</summary><section id="supplement-panel">Checking archive leads…</section></details>'+
 '<h3>Shared forecast files</h3>';
}
function render(d,curated){
 const {companies,year,fresh}=build(d,curated);
 rows=companies;
 const n=fn=>rows.filter(fn).length;
 const files=d.files.reduce((a,f)=>a+f.n,0),done=d.files.reduce((a,f)=>a+(f.state==='done'?f.n:0),0);
 const metric=(label,count,total,caption)=>'<div><div class="label">'+label+'</div><strong>'+count+' <small>/ '+total+'</small></strong><p>'+caption+'</p></div>';
 $('summary').innerHTML=metric('ARCHIVE FILES',done,files,'Processed across sources')+
  metric('HISTORY READY',n(c=>c.enough),rows.length,n(c=>!c.enough)+' need more evidence')+
  metric('Q1–Q4 COVERAGE',n(c=>c.available===4),rows.length,n(c=>c.quarters.every(x=>x.level==='validated'))+' fully validated')+
  metric('INPUTS CHANGED',n(c=>c.changed),rows.length,'Awaiting a model refresh');
 const guards=[d.storage_blocked&&'Fetch paused above the 360 MB database limit.',d.cooldown&&'Fetch on hold until '+time(d.cooldown)+'.'].filter(Boolean);
 const alerts=[...guards];
 if(!fresh)alerts.push('Automatic results are missing, invalid or over 72 hours old.');
 if(!curated)alerts.push('Validated file unavailable.');
 $('access').textContent=d.operator?'Operator':'Read only';
 $('controls').innerHTML=Object.entries(steps).map(([key,[title,description,cron,when]])=>{
  const s=d.schedules.find(x=>x.step===key);
  if(!s?.active)alerts.push(title+' schedule inactive or missing.');
  if(s?.last_status==='failed')alerts.push(title+' failed. Check activity.');
  const disabled=running||(key==='fetch'&&guards.length>0);
  return '<article><strong>'+title+'</strong><small>'+(!s?.active?'Inactive':s.schedule===cron?when:esc(s.schedule))+' · '+esc(s?.last_status||'No status')+'</small><p>'+description+'</p>'+
    (d.operator?'<button data-step="'+key+'" '+(disabled?'disabled':'')+'>Run once</button>':'')+'</article>';
 }).join('');
 const auto=d.schedules.find(s=>s.step==='forecast'&&s.active);
 $('schedule').className='strip'+(alerts.length?' warn':'');
 $('schedule').innerHTML='<b>'+(auto?'Automatic refresh on':'Automatic refresh off')+'</b><span>'+
 (auto?'The next successful run rechecks eligible evidence '+(auto.schedule===steps.forecast[2]?'daily at 18:46 UTC':'on the schedule below')+'. New data may still leave gaps. ':'')+
 'Last model update · '+time(d.refreshed)+' '+esc(alerts.join(' '))+'</span>';
 $('year').textContent=year+' hiring waves';
 const named=names=>Object.fromEntries(names.map(x=>[x,x]));
 options('company','All companies',named(rows.map(x=>x.name)));
 options('source','All evidence sources',{...named([...new Set(rows.flatMap(x=>x.providers))].sort()),none:'No evidence'});
 options('level','All levels',levels);
 options('stage','All stages',{enough:'Sufficient history',changed:'Changed inputs',...labels});
 list();
 $('archive').innerHTML=recovery(d.archive_recovery)+'<p>Files are shared across employers. A processed file may contain no qualifying jobs. One file can be requested per scheduled fetch. Failed downloads wait 24 hours between attempts, up to three attempts. '+esc(guards.join(' '))+'</p>'+
 (files?table(['Source','State','Files','Eligible to retry or fetch','Last request','Details'],d.files.map(f=>[
 f.provider,f.state,f.n,f.eligible,time(f.requested),({pending:'Queued for download',done:'Processed',waiting:'Waiting for response or parsing'})[f.state]||
 failure(f.state)+(f.exhausted?' · '+f.exhausted+' reached retry limit':'')])):'No files indexed yet.');
 $('log').innerHTML='<p>Latest pipeline events across all companies. A successful scheduled run can skip work when there is no eligible file or a limit applies.</p>'+
 (d.events.length?table(['Started','Stage','Origin','Status','Details'],d.events.map(e=>[time(e.started),steps[e.step]?.[0]||e.step,e.origin,e.status,failure(e.detail)||'—'])):'No recent events recorded.');
 $('workspace').hidden=false;
}
let client,version=0,reading=false;
const dialog=$('confirm');
function clear(message){
 version++;
 reading=false;
 dialog.close();
 rows=[];
 expanded='';
 $('workspace').hidden=true;
 for(const id of [...criteria,'controls','archive','log','ledger','summary','schedule','total','companies','result','access'])$(id).replaceChildren();
 $('stamp').textContent=message;
}
function attachStudy(ticket,id,rpc,draw){
 const panel=$(id);
 if(!panel)return;
 const parent=panel.parentElement;
 let loaded=false;
 parent.addEventListener('toggle',async()=>{
  if(!parent.open||loaded||!panel.isConnected||ticket!==version)return;
  loaded=true;
  try{
   const {data,error}=await client.rpc(rpc).abortSignal(AbortSignal.timeout(12000));
   if(ticket!==version||!panel.isConnected)return;
   if(error||!data)throw Error();
   panel.innerHTML=draw(data,table);
  }catch{
   loaded=false;
   if(panel.isConnected)panel.textContent='Comparison unavailable. Close and reopen to retry.';
  }
 });
}
async function marketSummary(ticket){
 const panel=$('market-summary');
 if(!panel)return;
 try{
  const {data,error}=await client.rpc('hs_market_summary_v1').abortSignal(AbortSignal.timeout(10000));
  if(ticket!==version||!panel.isConnected)return;
  if(error)throw Error();
  const labels={contracts:'Federal contracts',sec:'SEC filings',qcew:'Private payrolls',qwi:'Hiring and separations'};
  panel.innerHTML='<h3>External indicators</h3><p>Research only. Regional measures cover Orange and Los Angeles counties. Period dates can precede publication. Last change excludes unchanged checks.</p>'+
   table(['Source','Coverage','Records','First period','Latest period','Last change'],Object.entries(labels).map(([key,label])=>{
    const item=data?.[key];
    return item?[label,item.entities+(['qcew','qwi'].includes(key)?' counties':' employers'),item.series,item.earliest,item.latest,time(item.changed)]:
     [label,'Awaiting data','—','—','—','—'];
   }));
 }catch{if(panel.isConnected)panel.textContent='External indicators unavailable.';}
}
async function refreshLedger(ticket){
 const panel=$('ledger');
 if(!panel)return;
 try{
  const {data,error}=await client.rpc('hs_forward_tracker_v1').abortSignal(AbortSignal.timeout(9000));
  if(ticket!==version)return;
  if(error||!data)throw Error();
  renderLedger(panel,data,table,time);
 }catch{
  if(ticket===version)panel.textContent='Tracker unavailable. Refresh to retry.';
 }
}
async function refresh(){
 if(reading||running||dialog.open||document.hidden)return;
 const ticket=version;
 reading=true;
 $('stamp').textContent='Checking pipeline…';
 try{
  const signal=AbortSignal.timeout(15000);
  const [{data,error},curated]=await Promise.all([
   client.rpc('hs_forecast_console').abortSignal(signal),
   fetch('/company-waves.json',{credentials:'omit',cache:'no-store',signal}).then(r=>r.ok?r.json():null).catch(()=>null)
  ]);
  if(ticket!==version)return;
  if(error||!data?.companies?.length){
   clear(error?.code==='42501'?'Sign in with an authorised operations account.':'Pipeline unavailable. Check access and retry.');
   return;
  }
  render(data,curated);
  void refreshLedger(ticket);
  void marketSummary(ticket);
  attachStudy(ticket,'recovery-panel','hs_recovery_status_v1',renderRecovery);
  attachStudy(ticket,'supplement-panel','hs_supplement_status_v1',renderSupplement);
  attachStudy(ticket,'study-panel','hs_indicator_study_v1',renderStudy);
  attachStudy(ticket,'backtest-panel','hs_backtest_inputs_v1',renderBacktest);
  $('stamp').textContent=time(data.checked)+' · Every 5 min';
 }catch{if(ticket===version)clear('Unable to read pipeline. Refresh to retry.')}
 finally{if(ticket===version)reading=false;}
}
$('controls').onclick=e=>{
 const key=e.target.dataset.step;
 if(!Object.hasOwn(steps,key)||running||reading||dialog.open)return;
 const ticket=version;
 $('actionTitle').textContent=steps[key][0]+'?';
 $('actionBody').textContent=steps[key][1]+' This applies to the full pipeline. Filters do not limit the run.';
 dialog.returnValue='cancel';
 dialog.onclose=async()=>{
  if(ticket!==version||dialog.returnValue!=='run'||running||document.hidden)return;
  running=true;
  for(const b of $('controls').querySelectorAll('button'))b.disabled=true;
  $('result').textContent='Requesting '+steps[key][0]+'…';
  try{
   const {data,error}=await client.rpc('hs_run_forecast_stage',{p_step:key}).abortSignal(AbortSignal.timeout(60000));
   if(ticket!==version)return;
   if(error||!data?.status)throw Error();
   $('result').textContent=steps[key][0]+' · '+data.status+' · '+data.detail;
  }catch{if(ticket===version)$('result').textContent='Run unconfirmed. Check the activity log before retrying.';}
  finally{running=false;refresh();}
 };
 dialog.showModal();
};
try{
 const {url,key}=publicSettings(projectUrl,publicKey);
 client=window.supabase.createClient(url,key,{auth:{detectSessionInUrl:false}});
 client.auth.onAuthStateChange(event=>{
  if(['SIGNED_OUT','SIGNED_IN','INITIAL_SESSION'].includes(event)){
   clear(event==='SIGNED_OUT'?'Signed out':'Checking access…');
   if(event!=='SIGNED_OUT')setTimeout(refresh,0);
  }
 });
 $('refresh').onclick=refresh;
 setInterval(refresh,300000);
 document.addEventListener('visibilitychange',()=>document.hidden?clear('Paused'):refresh());
 window.addEventListener('pagehide',()=>clear('Paused'));
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
}catch{clear('Could not connect. Reload to retry.')}
