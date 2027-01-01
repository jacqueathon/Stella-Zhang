const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const local=location.origin==='http://127.0.0.1:8642';
let client,user,stats={},cur={},busy=false,page='review',retry=0,editing='',timer,epoch=0;
let start=Date.now(),session=0,filter={};
const labels=['Confirm','New employer','Wrong person','Edit title','Inconclusive','Duplicate','Skip'];
const key=k=>'net42:'+user+':'+k;
const read=k=>JSON.parse(localStorage.getItem(key(k))||'null');
const save=(k,v)=>localStorage.setItem(key(k),JSON.stringify(v));
function notice(text='',color='warn'){$('notice').textContent=text;$('notice').className=color}
function sync(text,color=''){$('sync').textContent=text;$('sync').className=color}
function saved(){sync(local?'Saved locally · PostgreSQL':'Saved to Supabase','ok')}
function clear(){
 epoch++;user=null;cur={};stats={};session=0;start=Date.now();busy=false;clearTimeout(timer);
 $('app').hidden=true;$('modal').close();for(const id of ['candidate','side','report','inside','identity'])$(id).replaceChildren();
 notice('Sign in with an authorised operations account.');sync('Offline')
}
async function api(req){
 const e=epoch;
 if(user)req={...req,account:user};
 let r;
 if(local){
 const res=await fetch('/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error(res.status===403?'denied':res.status===409?'conflict':'connection');
 r=await res.json()
 }else{
 const {data,error}=await client.rpc('net42_review',{req}).abortSignal(AbortSignal.timeout(12000));
 if(error)throw Error(['42501','PGRST301','PGRST303'].includes(error.code)?'denied':error.code==='P0001'?'conflict':'connection');
 r=data
 }
 if(e!==epoch)throw Error('session');return r
}
function url(s){try{let u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
const link=(v,label)=>url(v)?`<a target="_blank" rel="noopener noreferrer" href="${esc(url(v))}">${esc(label)}</a>`:'';
function direct(raw){
 const m=/^(?:https:\/\/)?(?:(?:www|[a-z]{2})\.)?linkedin\.com\/in\/([a-z0-9_-]{1,100})\/?(?:[?#][^\s]*)?$/i.exec((raw||'').trim());
 return m?'https://www.linkedin.com/in/'+m[1]:''
}
const profile=()=>direct(cur.card?.LinkedIn);
const typed=()=>($('linkedin')?.value||'').trim();
function previewLink(){
 const val=typed(),ok=direct(val);
 $('matched').checked=false;$('matched').disabled=val?!ok:!profile();
 $('linkHint').textContent=val?(ok?'Will save '+ok+' with 1, 2, 4 or 5.':'Paste a LinkedIn /in/ profile URL.'):'Leave blank to keep the existing record. Press Enter to return to shortcuts.';
 $('linkHint').className=val&&!ok?'bad':'muted'
}
function popup(s){
 if(!url(s))return notice('No attributed link is available.');
 let tab=window.open('about:blank','_blank');
 if(!tab){notice('Popup blocked. Use this link to continue. ');$('notice').insertAdjacentHTML('beforeend',link(s,'Open manually ↗'));return}
 tab.opener=null;tab.location.replace(s)
}
function search(){let d=cur.card;if(d)popup('https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords:d.Name+' '+d.Employer}))}
function dialog(title,inner,act=''){
 editing=act;$('prompt').textContent=title;$('inside').innerHTML=inner;$('submit').hidden=!act;$('modal').showModal();$('value')?.focus()
}
async function copy(n,btn){
 const d=cur.card;if(!d)return;
 const s=[d.Name,d.Name+' '+d.Employer,d.Name+' '+d.Title,d.Employer,d.Title][n];
 try{await navigator.clipboard.writeText(s);const orig=btn.dataset.label||btn.textContent;btn.dataset.label=orig;btn.textContent='✓ Copied!';btn.classList.add('ok');clearTimeout(btn.reset);btn.reset=setTimeout(()=>{btn.textContent=orig;btn.classList.remove('ok')},1500)}
 catch{dialog('Select and copy','<input id="value" aria-label="Copy manually" readonly>');$('value').value=s;$('value').select()}
}
const dl=o=>'<dl>'+Object.entries(o).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v??'Unknown')||'Unknown'}</dd></div>`).join('')+'</dl>';
const tiles=o=>'<div class="grid">'+Object.entries(o).map(([k,v])=>`<div class="stat"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')+'</div>';
function render(){
 const d=cur.card;
 $('identity').textContent=(local?'Local pilot · ':'')+stats.role+' / '+user.slice(0,8);
 $('candidate').innerHTML=!d?'<article><h2>No available reviews</h2><p>Assignments refresh automatically. Other reviewers may still hold leases.</p></article>':
 `<article><div class="flex"><div class="logo">${esc(d.Employer.slice(0,2).toUpperCase())}</div><div><strong>${esc(d.Employer)}</strong><div class="muted">${esc(d.Title)}</div></div><small style="margin-left:auto">${esc(cur.id)} · ${esc(cur.stage)} review</small></div>
 <div class="flex"><h2>${esc(d.Name)}</h2><button id="copy" data-copy="0">Copy name</button><button class="primary" id="search">Search on LinkedIn ↗</button>${profile()?'<button id="profile">View profile ↗</button>':''}</div>
 <div class="profileEdit"><label for="linkedin"><b>LinkedIn profile URL</b></label>
 <input id="linkedin" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="2048" placeholder="https://www.linkedin.com/in/…" aria-describedby="linkHint">
 <small id="linkHint" aria-live="polite">Paste a ${profile()?'replacement ':''}profile URL. Save with 1, 2, 4 or 5. Enter returns to shortcuts.</small>
 <div>${profile()?link(profile(),'Current profile ↗')+' · '+link(d.ProfileSource,'Source ↗')+' '+esc(d.ProfileStatus||'Needs review'):'No profile on file'}</div>
 <label><input type="checkbox" style="width:auto" id="matched" ${profile()?'':'disabled'}> I personally matched the profile to this person and employer (1)</label></div>
 <div class="question"><b>Check this</b> &nbsp; ${esc(d.Question||'Confirm the current identity and employer.')} ${cur.dispute?cur.dispute.map(x=>'<p>'+esc(labels[+x.choice-1]+' · '+x.company+' · '+x.title+' · '+(x.profile||'No URL'))+'</p>').join(''):''}</div>
 <div class="flex">${['Name + company','Name + title','Company','Title'].map((l,i)=>`<button data-copy="${i+1}">Copy ${l}</button>`).join('')}</div>
 ${dl({Department:d.Department,Seniority:d.Seniority,Location:d.City,'Relevance / 100':d.Score,Identity:d.Assessments?.identity,Employment:d.Assessments?.employment,'Hiring authority':d.Assessments?.authority,Freshness:d.Freshness})}
 <p>${esc(d.Evidence)}</p><p class="flex">${link(d.Primary,'Primary evidence ↗')} ${link(d.Secondary,'Supporting source ↗')} ${link(d.Additional,'Additional ↗')} <small>Checked ${esc(d.Checked)} · ${esc(d.Published)}</small></p>
 <div class="actions">${labels.map((l,i)=>`<button ${i===0?'class="primary"':''} data-act="${i===6?'skip':i+1}">${i===6?'S':i+1} &nbsp;${l}</button>`).join('')}</div>
 <p><small>Confirm covers identity and employment. Publication stays on hold.</small></p>
 <details><summary>Background, education and evidence</summary>${dl({University:d.University,Degree:d.Degree,UCI:d.UCI,Merage:d.Merage,Previous:d.Previous,Specialisation:d.Specialization,Function:d['Career functions'],Recruiting:d.Recruitment,Source:d.Source,Latest:d.Latest,...d.Assessments})}</details>
 <details><summary>Company vacancies · ${d.Jobs?.length||0} examples</summary>${(d.Jobs||[]).map(j=>'<p>'+link(j.source_url,j.title)+' '+esc(j.location)+'</p>').join('')||'No recent sample'}<small>Snapshot only. No vacancy assignment implied.</small></details></article>`;
 $('side').innerHTML=`<div class="tag">Your session</div>${tiles({'Today':stats.mine,'Queue':stats.remaining})}<p>${session} decisions in ${Math.floor((Date.now()-start)/60000)} min</p><div class="bar"><i style="width:${100*session/Math.max(1,session+stats.remaining)}%"></i></div><h3>Up next</h3>${(cur.upcoming||[]).map(r=>`<div class="line"><b>${esc(r.company)}</b><br><small>${esc(r.department)}</small></div>`).join('')}<h3>Recent activity</h3>${(stats.recent||[]).map(x=>'<p>'+esc(labels[+x.action-1]||x.action)+' · '+esc(new Date(x.stamp).toLocaleTimeString())+'</p>').join('')}<small>Only your current card is reserved.</small>`;
 $('app').hidden=false;if(page!=='review')report()
}
function report(){
 const list=stats.rows||[],team=stats.team||[],sum=k=>team.reduce((s,r)=>s+Number(r[k]),0),n=sum('n'),avg=n?team.reduce((s,r)=>s+r.n*r.mean,0)/n:0;
 const pct=(a,b)=>b?Math.round(a*100/b)+'%':'—';
 const admin=stats.role==='admin';
 const ranking=(stats.quality||[]).filter(q=>q.judged>=3).map(q=>({...q,points:Math.round(100*q.correct/q.judged*Math.log2(1+(team.find(t=>t.reviewer===q.reviewer)?.n||0)))})).sort((a,b)=>b.points-a.points);
 if(page==='team'){
 $('report').innerHTML=tiles({'Active leases':stats.active,'Team decisions':n,'Last hour':sum('hourly'),'Mean seconds':avg.toFixed(1),Remaining:stats.remaining,'ETA at current pace':sum('hourly')?Math.ceil(60*stats.remaining/sum('hourly'))+' min':'—','Employers with links':new Set(list.filter(r=>r.link).map(r=>r.company)).size,'Reviewer minutes':n?Math.ceil(avg*stats.remaining/60):'—',Corrections:pct(sum('corrections'),n),Rejections:pct(sum('rejected'),n),'QC agreement':pct(sum('agreed'),sum('qc')),'Disputes waiting':stats.conflicts})+
 '<h3>Contributions</h3><div class="scroll"><table><tr><th>Reviewer</th><th>Decisions</th><th>Mean seconds</th><th>QC agreement</th></tr>'+team.map(r=>`<tr><td>${esc(r.reviewer||'Other reviewers')}</td><td>${r.n}</td><td>${r.mean}</td><td>${pct(r.agreed,r.qc)}</td></tr>`).join('')+'</table></div><p>Team totals exclude open QC cases. Agreement measures matching independent votes. Accuracy requires adjudication.</p>'+
 (admin?`<details><summary>Quality leaderboard</summary><p>Points use agreement with an independent administrator on disputed cases × log₂(1 + completed decisions). Three adjudicated reviews required. This sample covers disputes only.</p>${ranking.map(q=>'<p>'+esc(q.reviewer)+' · '+q.points+' points · '+q.correct+'/'+q.judged+' matched</p>').join('')||'No qualifying reviews yet.'}</details><h3>Reviewer access</h3><div class="flex"><button data-admin="grant">Grant by account UUID</button><button data-admin="sample">QC sample · ${stats.rate}%</button><button data-admin="secondary">Request second review</button></div>${(stats.accounts||[]).map(a=>`<div class="line">${esc(a.uid)} · ${esc(a.level)} ${a.level==='reviewer'?'<button data-revoke="'+esc(a.uid)+'">Revoke</button>':''}</div>`).join('')}`:'');return
 }
 const fields={availability:'LinkedIn',company:'Employer',industry:'Industry',dept:'Department',city:'Location',school:'University',level:'Seniority',status:'Status',confidence:'Confidence',fresh:'Freshness',activity:'Recruiting',jobs:'Job sample',origin:'Pilot'};
 let rows=list.map(r=>({...r,availability:r.link?'Direct URL':'Research only',industry:stats.coverage?.find(e=>e.company===r.company)?.industry||'Unknown',jobs:r.jobs?'Available':'Missing'}));
 const filters=Object.entries(fields).map(([k,v])=>`<select data-field="${k}" aria-label="${v}"><option value="">${v}</option>${[...new Set(rows.map(r=>r[k]||'Unknown'))].sort().map(t=>`<option ${filter[k]===t?'selected':''}>${esc(t)}</option>`).join('')}</select>`).join('');
 rows=rows.filter(r=>Object.keys(filter).every(k=>!filter[k]||filter[k]===(r[k]||'Unknown')));
 const count=f=>rows.filter(f).length,coverage=stats.coverage||[],num=c=>count(r=>r.company===c),covered=coverage.filter(c=>num(c.company));
 $('report').innerHTML='<div class="flex">'+filters+'</div>'+tiles({Records:rows.length,'Auto verified':count(r=>r.status==='verified'),'Manual confirmations':count(r=>r.status==='manual'),'In review':stats.remaining,'Direct links':count(r=>r.link),'UCI degrees':count(r=>r.uci==='Yes'),'Recruiting roles':count(r=>r.dept==='Talent acquisition'),'Hiring signals':count(r=>r.authority==='Confirmed'),Rejected:count(r=>r.status==='rejected'),Overdue:count(r=>r.due&&new Date(r.due)<new Date()),'Pilot coverage':covered.length+'/'+coverage.length,'20+ leads':covered.filter(c=>num(c.company)>=20).length,'30+ leads':covered.filter(c=>num(c.company)>=30).length,'DB KiB':Math.ceil(stats.bytes/1024)})+
 '<p>Queue and storage are global. Employment and category counts include reported claims. V3 fixtures are outside the 30-employer goal.</p><h3>LinkedIn review list</h3><p>Open each profile yourself to check the person and employer. The source may be out of date.</p>'+rows.filter(r=>r.link&&/^(pending|partial|conflict|verified|manual|outdated|V3 assessed)$/.test(r.status)).sort((a,b)=>Number(b.score)-Number(a.score)).map(r=>`<div class="line"><b>${esc(r.name)}</b> · ${esc(r.company)} · ${esc(r.title)}<br>${link(r.url,'View profile ↗')} &nbsp; ${link(r.source,'Source ↗')} · ${esc(r.profile||'Needs review')} · ${esc(r.status)}</div>`).join('')+'<h3>Research tasks</h3>'+dl(stats.tasks||{})+'<h3>Coverage by employer</h3>'+coverage.filter(e=>!filter.company||filter.company===e.company).map(e=>`<div class="line">${esc(e.company)} · ${num(e.company)} leads · ${count(r=>r.company===e.company&&r.link)} direct profiles · ${esc(e.jobs)} openings in snapshot<div class="bar"><i style="width:${Math.min(100,num(e.company)/30*100)}%"></i></div></div>`).join('')
}
function change(p){
 page=p;$('desk').hidden=p!=='review';$('report').hidden=p==='review';for(const id of ['team','review','metrics'])$(id).classList.toggle('chosen',id===p);if(p!=='review')report()
}
async function load(){
 const e=epoch;if(busy)return;busy=true;
 try{
 stats=await api({op:'stats'});user=stats.uid;
 if(read('pending')){busy=false;return submit(read('pending'))}
 cur=await api({op:'claim'});notice();render();sync(local?'Local PostgreSQL':'Connected');retry=0
 }catch(err){failed(err)}finally{if(e===epoch)busy=false}
}
function failed(err){
 if(err.message==='session')return;
 if(err.message==='denied'){clear();notice('Authorised reviewer access required. Sign in again or contact the administrator.','bad');return}
 if(err.message==='conflict'){
 sync('Review conflict','bad');notice('The assignment or edit changed. Your decision was not accepted. ');
 $('notice').insertAdjacentHTML('beforeend','<button id="discard">Discard pending edit and reload</button>');return
 }
 sync(navigator.onLine?'Synchronisation failed':'Offline','bad');notice('Retrying automatically. Pending decisions stay on this device.','bad');
 clearTimeout(timer);timer=setTimeout(load,Math.min(30000,1000*2**retry++))
}
async function submit(req){
 if(busy||!user)return;
 let e=epoch;busy=true;sync('Synchronising','warn');
 try{
 save('pending',req);
 const result=await api(req);
 if(result.invalid){save('pending',null);sync('Check URL','bad');notice(result.invalid,'bad');if(!cur.id)setTimeout(load,100);return}
 if(!result.ok)throw Error('connection');
 save('pending',null);
 if(labels[+req.op-1]||req.op==='skip'){save('last',{id:req.id,tx:req.tx,op:req.op});if(req.op!=='skip')session++}
 if(req.op==='undo'){if(read('last')?.op!=='skip')session=Math.max(0,session-1);save('last',null)}
 if($('linkedin'))$('linkedin').value='';const t=performance.now();saved();notice();cur={};$('candidate').replaceChildren();
 cur=await api({op:'claim'});render();
 const elapsed=performance.now()-t;
 stats=await api({op:'stats'});render();retry=0;
 notice('✓ Saved · Next assignment '+Math.round(elapsed)+' ms','ok')
 }catch(err){failed(err)}finally{if(epoch===e)busy=false}
}
function decide(op,val){
 if(busy||!user||read('pending'))return;
 const req={op,tx:crypto.randomUUID(),value:val};
 if(op==='undo'){
 const prev=read('last');if(!prev)return notice('No recent decision on this device.');
 req.previous=prev.tx;req.id=prev.id
 }else if(['1','2','3','4','5','6','skip'].includes(op)){
 if(!cur.id)return;
 if(typed()){
 if(!['1','2','4','5'].includes(op))return notice('Clear the pasted URL before rejecting, flagging a duplicate or skipping.','bad');
 req.profile=direct(typed());if(!req.profile){notice('Use a direct LinkedIn /in/ profile URL.','bad');$('linkedin').focus();return}
 }
 req.id=cur.id;req.version=cur.version;if(op==='1')req.matched=Boolean($('matched')?.checked);
 if(!val&&(op==='2'||op==='4'))return dialog(op==='2'?'Correct employer':'Correct job title','<input id="value" required minlength="2" maxlength="140" autocomplete="off" aria-label="Correction">',op)
 }else if(op==='secondary')req.id=val;
 submit(req)
}
$('form').onsubmit=e=>{e.preventDefault();if(!editing)return;let v=$('value').value.trim();if(!v)return;$('modal').close();decide(editing,v)};
$('close').onclick=()=>$('modal').close();
$('help').onclick=()=>dialog('Shortcuts','<p>C · Copy full name<br>Shift+C · Copy name and employer<br>L · Search on LinkedIn<br>P · Open attributed profile<br>E · Open evidence</p><p>1 Confirm · 2 Employer · 3 Wrong person · 4 Title · 5 Inconclusive · 6 Duplicate</p><p>S Skip for 8 hours · Z Undo within 15 minutes · Esc Close · Enter Save a correction · ? Help</p>');
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(['metrics','review','team'].includes(b.id))change(b.id);
 if(b.dataset.copy!==undefined)copy(+b.dataset.copy,b);
 if(b.id==='search')search();
 if(b.id==='profile')popup(typed()?direct(typed()):profile());
 if(b.id==='undo')decide('undo');
 if(b.dataset.act)decide(b.dataset.act);
 if(b.id==='discard'){save('pending',null);load()}
 if(b.dataset.admin)dialog(b.textContent,'<input required id="value" aria-label="Value" '+(b.dataset.admin==='sample'?'type="number" min="0" max="100"':b.dataset.admin==='grant'?'placeholder="Supabase account UUID" pattern="[0-9a-fA-F-]{36}"':'placeholder="Candidate ID"')+'>',b.dataset.admin);
 if(b.dataset.revoke)decide('revoke',b.dataset.revoke)
});
document.addEventListener('change',e=>{if(e.target.dataset.field){filter[e.target.dataset.field]=e.target.value;report()}});
document.addEventListener('input',e=>{if(e.target.id==='linkedin')previewLink()});
document.addEventListener('keydown',e=>{
 if(e.target.id==='linkedin'&&['Enter','Escape'].includes(e.key)){e.preventDefault();e.target.blur();return}
 if(e.repeat||busy||e.ctrlKey||e.metaKey||e.altKey||$('modal').open||e.target.closest('input,textarea,select,[contenteditable]')||!user||page!=='review')return;
 const k=e.key.toLowerCase();if(k==='?')return $('help').click();
 if(k==='z')return decide('undo');
 if(!cur.card)return;
 if(k==='c')copy(e.shiftKey?1:0,$('copy'));
 if(k==='l')search();if(k==='p')popup(typed()?direct(typed()):profile());if(k==='e')popup(cur.card.Primary);
 if(k==='s')decide('skip');if(/^[1-6]$/.test(k))decide(k)
});
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{hiddenAt=document.hidden?Date.now():0;if(!document.hidden&&user&&!busy&&!$('modal').open&&!$('matched')?.checked&&!typed())load()});
window.addEventListener('online',()=>{if(!typed()||user&&read('pending'))load()});
window.addEventListener('offline',()=>sync('Offline'));
window.addEventListener('focus',()=>{if(!$('modal').open&&document.activeElement?.tagName==='BUTTON')document.activeElement.blur()});
setInterval(async()=>{
 if(busy||!user||read('pending')||(hiddenAt&&Date.now()-hiddenAt>300000))return;
 if(!cur.id)return load();const e=epoch;
 try{await api({op:'renew',id:cur.id,version:cur.version});if(e!==epoch||busy)return;stats=await api({op:'stats'});if(page!=='review')report()}
 catch(err){if(err.message==='conflict')load();else failed(err)}
},45000);
if(local)load();
else try{
 const {projectUrl,publicKey}=await import('../../account/config.mjs');
 const {publicSettings}=await import('../../account/settings.mjs');
 const {url:host,key:pk}=publicSettings(projectUrl,publicKey);
 if(new URL(host).hostname==='ifjnbaphheuhunpvyqvk.supabase.co')throw Error('development only');
 client=window.supabase.createClient(host,pk,{auth:{detectSessionInUrl:false}});
 client.auth.onAuthStateChange((event,s)=>{
 if(!s){clear();return}
 if(s.user.id!==user){clear();setTimeout(load,0)}
 })
}catch{clear();notice('The isolated development service is unavailable. Open the local pilot launcher.')}
