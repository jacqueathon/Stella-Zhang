const quarter=d=>d.slice(0,4)+' Q'+Math.ceil(Number(d.slice(5,7))/3);
const index=d=>4*Number(d.slice(0,4))+Math.ceil(Number(d.slice(5,7))/3);
const pct=p=>(p*100).toFixed(2)+'%';
const done=r=>typeof r.wave==='boolean';
const lead=r=>index(r.target)-index(r.origin);
const score=(rows,k)=>rows.reduce((s,r)=>s+(Number(r.wave)-r[k])**2,0)/rows.length;

export function compare(rows){
 const groups=new Map();
 for(const r of rows.filter(done)){
  const q=lead(r);
  if(!groups.has(q))groups.set(q,[]);
  groups.get(q).push(r);
 }
 return [...groups].sort(([a],[b])=>a-b).map(([q,g])=>[
  q+'Q',g.length,new Set(g.map(r=>r.company)).size,g.filter(r=>r.wave).length,
  score(g,'probability').toFixed(4),score(g,'baseline').toFixed(4)
 ]);
}

export function trackerBody(rows,table,time){
 if(!rows.length)return '<p>No forecasts match these filters.</p>';
 const scored=rows.filter(done),scores=compare(rows);
 const first=rows.filter(r=>!done(r)).map(r=>r.eligible).sort()[0];
 return '<p><strong>'+rows.length+' locked</strong> · '+new Set(rows.map(r=>r.company)).size+
  ' employers · '+scored.length+' scored · '+rows.reduce((s,r)=>s+r.revisions,0)+' later revisions</p>'+
  (first?'<p>Earliest pending assessment · '+first+' Pacific time, subject to complete evidence.</p>':'')+
  (scores.length?'<h3>Performance by quarter lead</h3><p>Lower Brier scores are better. Each lead uses the same outcomes for the forecast and baseline.</p>'+
   table(['Lead','Scored','Employers','Waves','Forecast','Baseline'],scores):
   '<p>Scores will appear after the reporting lag. Missing quarters remain unscored.</p>')+
  table(['Employer','Target','Lead','Forecast','Baseline','Result','Revisions'],rows.map(r=>[
   r.company,quarter(r.target),lead(r)+'Q',pct(r.probability),pct(r.baseline),
   done(r)?(r.wave?'Wave':'No wave'):r.status,r.revisions]))+
  '<details><summary>Evidence and timestamps</summary>'+
  table(['Employer','Target','Issued','Locked','Training cases','First eligible','Assessed','Ads','Breadth','Median'],
   rows.map(r=>[r.company,quarter(r.target),time(r.issued),time(r.sealed),r.samples,r.eligible,
    r.graded?time(r.graded):'—',r.ads??'—',r.breadth??'—',r.median??'—']))+'</details>';
}

export function renderLedger(panel,data,table,time){
 const rows=data.rows;
 const previous=panel.querySelectorAll('select');
 const tools=document.createElement('div'),body=document.createElement('div');
 tools.className='tools';
 function filter(title,items,i){
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=title+' ';
  select.add(new Option('All',''));
  for(const item of [...new Set(items)].sort())select.add(new Option(item,item));
  if(items.includes(previous[i]?.value))select.value=previous[i].value;
  label.append(select);
  tools.append(label);
  return select;
 }
 const company=filter('Employer',rows.map(r=>r.company),0);
 const target=filter('Target',rows.map(r=>quarter(r.target)),1);
 const draw=()=>{body.innerHTML=trackerBody(rows.filter(r=>
  (!company.value||company.value===r.company)&&(!target.value||target.value===quarter(r.target))),table,time);};
 tools.onchange=draw;
 const status=document.createElement('p');
 status.textContent=data.check?'Last check · '+time(data.check.checked)+' · '+data.check.state:'Awaiting first check';
 const guide=document.createElement('p');
 guide.className='guide';
 guide.textContent='The first forecast per employer, origin and target is locked. The lead counts calendar quarters from origin to target. A wave needs at least 10 ads, three categories with two ads each and volume at least 125% of the previous four-quarter median. Scoring starts 14 days after quarter-end. The historical replay uses a different definition.';
 panel.replaceChildren(status,tools,body,guide);
 draw();
}
