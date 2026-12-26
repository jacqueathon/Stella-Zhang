const labels={contracts:'Net obligations',revenue:'Revenue',research:'R&D expense',
  payroll:'Payroll jobs',hires:'Hires',separations:'Separations'};
const areas={'06037':'Los Angeles County','06059':'Orange County'};
const period=s=>Number(s.slice(0,4))*4+(Number(s.slice(5,7))-1)/3;
const quarter=q=>Math.floor(q/4)+' Q'+(q%4+1);
const percent=x=>(x>0?'+':'')+x.toFixed(2)+'%';
const count=x=>x.toLocaleString('en-US');

export function analyse({signals,ads,cutoff}) {
  const end=period(cutoff);
  const series=new Map(),jobs=new Map();
  for(const [entity,date,n] of ads??[]){
    if(period(date)<end && Number.isInteger(n) && n>0)jobs.set(entity+'|'+period(date),n);
  }
  for(const [entity,metric,date,n,scope,observed] of signals??[]){
    const q=period(date);
    if(q>=end || !Number.isFinite(n) || !Object.hasOwn(labels,metric))continue;
    const id=entity+'|'+metric;
    if(!series.has(id))series.set(id,{entity,metric,points:new Map()});
    const points=series.get(id).points;
    if(points.has(q))throw Error('Duplicate quarter');
    points.set(q,{n,scope,observed});
  }
  const pairs=[],latest=[];
  for(const {entity,metric,points} of series.values()){
    const last=Math.max(...points.keys());
    for(const [q,now] of points){
      const before=points.get(q-4);
      const gap=!before?'Missing prior year':before.scope!==now.scope?'Coverage changed':
        before.n<=0?'Non-positive baseline':'';
      const change=gap?null:100*(now.n-before.n)/before.n;
      const start=jobs.get(entity+'|'+q),next=jobs.get(entity+'|'+(q+1));
      const reason=gap || (q+1>=end?'Next quarter open':!start||!next?'Missing ad evidence':'');
      const item={entity,metric,q,change,gap,reason,start,next,now:now.n};
      if(q===last)latest.push(item);
      if(!reason)pairs.push({...item,up:next>start,high:change>=10});
    }
  }
  const groups=new Map();
  for(const x of latest){
    if(areas[x.entity] || x.q!==end-1 || x.change===null || x.change<10)continue;
    if(!groups.has(x.entity))groups.set(x.entity,[]);
    groups.get(x.entity).push(x);
  }
  const watch=[...groups.values()].filter(g=>g.length>=2).sort((a,b)=>b.length-a.length);
  return {pairs,latest,watch};
}

export function renderStudy(data,table){
  const {latest,pairs,watch}=analyse(data);
  if(!latest.length)return '<p>No completed indicators available.</p>';
  const name=e=>areas[e]||e;
  const split=items=>items.length?items.filter(x=>x.up).length+' of '+items.length:'No pairs';
  const summary=Object.entries(labels).map(([metric,label])=>{
    const group=pairs.filter(x=>x.metric===metric);
    return [label,new Set(group.map(x=>x.entity)).size,split(group.filter(x=>x.high)),split(group.filter(x=>!x.high))];
  });
  const detail=latest.map(x=>[name(x.entity),labels[x.metric],quarter(x.q),
    (areas[x.entity]?'':'$')+count(x.now),x.gap||percent(x.change),x.reason||count(x.start)+' → '+count(x.next)]);
  return '<h3>Indicators and subsequent job postings</h3>'+
    '<p><strong>Expansion watch · '+quarter(period(data.cutoff)-1)+'</strong> · Two or more company measures rose at least 10% year on year. Financial quarters are grouped by end date. Hiring plans remain unconfirmed.</p>'+
    (watch.length?table(['Employer','Rising measures'],watch.map(group=>[group[0].entity,
      group.map(x=>labels[x.metric]+' '+percent(x.change)).join(' · ')])):'<p>No companies meet both criteria.</p>')+
    '<p>'+pairs.length+' historical comparisons across '+latest.length+' series. Each cell counts how often observed job ads rose in the following quarter. Groups use a 10% year-on-year change for exploration.</p>'+
    table(['Indicator','Employers or counties','Up 10% or more','All smaller changes or falls'],summary)+
    '<p>Historical association only. Imports can postdate the outcome. Coverage changes can look like hiring. County measures span 12 sectors and use selected cities for ad counts. Separations include people leaving jobs.</p>'+
    '<details><summary>Latest reported quarters and missing evidence</summary>'+
    table(['Employer or county','Indicator','Quarter','Value','Year on year','Following quarter ads'],detail)+'</details>'+
    '<details><summary>Inspect matched quarters</summary>'+
    table(['Employer or county','Indicator','Quarter','Year on year','Ads','Next quarter ads'],
      pairs.map(x=>[name(x.entity),labels[x.metric],quarter(x.q),percent(x.change),count(x.start),count(x.next)]))+'</details>';
}
