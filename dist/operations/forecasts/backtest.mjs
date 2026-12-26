// Each origin is the end of a complete Pacific calendar quarter.
const qid=s=>4*Number(s.slice(0,4))+Math.floor((Number(s.slice(5,7))-1)/3);
const label=q=>Math.floor(q/4)+' Q'+(q%4+1);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const key=(...parts)=>JSON.stringify(parts);
const deltas=(n,b)=>b>0?Math.max(-1,Math.min(2,(n-b)/b)):null;
const fields=['Log ad volume','Ad growth','Season','Season cosine','Net obligations','Revenue','R&D','Payroll','Hires','Separations','Reviewed developments'];
const revenue=['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'];
const regional=['payroll','hires','separations'];

// Apply availability BEFORE choosing a revision. The RPC orders revisions oldest first.
export function snapshot(rows,origin,strict){
  const latest=new Map(),out=new Map(),parts=new Map();
  for(const row of rows){
    const [src,id,period,dim,seen,f]=row;
    const q=qid(period);
    if(q>origin || (strict && (!seen||qid(seen)>origin)))continue;
    if(src==='sec' && (!f.filed||qid(f.filed)>origin||f.duration!=='quarter'))continue;
    latest.set(key(src,id,period,dim),row);
  }
  for(const [src,id,period,dim,,f] of latest.values()){
    const q=qid(period);
    if(src==='sec'){
      for(const tag of [...revenue,'ResearchAndDevelopmentExpense']){
        const value=f.usd[tag];
        if(!Number.isFinite(value))continue;
        const k=key(id,q,tag),order=f.filed+'/'+dim;
        if(!out.has(k)||order<out.get(k).order)out.set(k,{value,scope:f.cik,order});
      }
      continue;
    }
    const values=src==='contracts'?[['contracts',f.net_cents]]:
      src==='qcew'?[['payroll',f.jobs_end]]:[['hires',f.hires],['separations',f.separations]];
    for(const [metric,value] of values){
      if(!Number.isFinite(value))continue;
      const k=key(id,q,metric);
      if(!parts.has(k))parts.set(k,{metric,dims:[],value:0});
      const group=parts.get(k);
      group.dims.push(dim);
      group.value+=value;
    }
  }
  for(const [k,g] of parts){
    if(g.metric==='contracts'||new Set(g.dims).size===12)out.set(k,{value:g.value,scope:g.dims.sort().join(',')});
  }
  return out;
}

function growth(s,id,q,tags,lag){
  for(let i=lag;i<=lag+1;i++)for(const tag of tags){
    const a=s.get(key(id,q-i,tag)),b=s.get(key(id,q-i-4,tag));
    if(a&&b&&a.scope===b.scope&&b.value>0)return deltas(a.value,b.value);
  }
  return null;
}

export function examples(data,strict,includeOpen=false){
  const counts=new Map(),regions=new Map(),byQuarter=new Map(),result=[];
  for(const [firm,date,county,total,timely] of data.jobs??[]){
    const n=strict?timely:total,q=qid(date),k=key(firm,q);
    if(!(n>0)||q>=qid(data.cutoff))continue;
    counts.set(k,(counts.get(k)||0)+n);
    if(!byQuarter.has(q))byQuarter.set(q,new Set());
    byQuarter.get(q).add(firm);
    if(county){
      if(!regions.has(k))regions.set(k,[]);
      regions.get(k).push([county,n]);
    }
  }
  for(const [q,firms] of byQuarter){
    const s=snapshot(data.market??[],q,strict);
    for(const firm of firms){
      const k=key(firm,q),n=counts.get(k),prev=counts.get(key(firm,q-1)),next=counts.get(key(firm,q+1));
      if(!prev||(!next&&!(includeOpen&&q===qid(data.cutoff)-1)))continue;
      const local=regions.get(k)??[];
      const county=local.find(([,num])=>num>n/2)?.[0];
      const context=regional.map(metric=>county?growth(s,county,q,[metric],metric==='payroll'?2:3):null);
      const events=(data.events??[]).filter(([name,date,known])=>name===firm&&qid(date)===q&&known&&qid(known)<=q);
      const phase=q%4*Math.PI/2;
      const x=[Math.log1p(n),deltas(n,prev),Math.sin(phase),Math.cos(phase),
        growth(s,firm,q,['contracts'],1),growth(s,firm,q,revenue,1),
        growth(s,firm,q,['ResearchAndDevelopmentExpense'],1),...context,
        events.length?Math.log1p(events.length):null];
      result.push({firm,q,x,y:next===undefined?null:Number(next>=n+5 && next>=1.25*n)});
    }
  }
  return result.sort((a,b)=>a.q-b.q||a.firm.localeCompare(b.firm));
}

// Ridge logistic regression. Missing values map to the training mean.
// Features without at least three measured training values have zero weight.
function fit(train,width){
  const stats=fields.slice(0,width).map((_,i)=>{
    const v=train.map(r=>r.x[i]).filter(Number.isFinite);
    if(v.length<3)return null;
    const m=mean(v),sd=Math.sqrt(mean(v.map(a=>(a-m)**2)));
    return sd>1e-6?[m,sd]:null;
  });
  const vector=r=>[1,...stats.map((s,i)=>s&&Number.isFinite(r.x[i])?
    Math.max(-3,Math.min(3,(r.x[i]-s[0])/s[1])):0)];
  const xs=train.map(vector),w=Array(width+1).fill(0);
  const predict=v=>1/(1+Math.exp(-v.reduce((sum,x,j)=>sum+x*w[j],0)));
  for(let step=0;step<180;step++){
    const gradient=w.map((x,j)=>j?0.1*x:0);
    xs.forEach((v,i)=>{
      const err=(predict(v)-train[i].y)/train.length;
      v.forEach((x,j)=>{gradient[j]+=err*x;});
    });
    gradient.forEach((x,j)=>{w[j]-=0.15*x;});
  }
  return r=>predict(vector(r));
}

function trainModels(train){
  const positives=train.filter(r=>r.y).length;
  if(train.length<20||Math.min(positives,train.length-positives)<3||new Set(train.map(r=>r.q)).size<3)return null;
  const rate=(positives+1)/(train.length+2),baseline=fit(train,4),full=fit(train,fields.length);
  return r=>({...r,rate,history:baseline(r),full:full(r)});
}

export function researchForecast(rows){
  const model=trainModels(rows.filter(r=>r.y!==null));
  return model?rows.filter(r=>r.y===null).map(model):[];
}

export function evaluate(input){
  const rows=input.filter(r=>r.y!==null);
  const folds=[],predictions=[];
  for(const q of [...new Set(rows.map(r=>r.q))].sort((a,b)=>a-b)){
    // Last training outcome closes at the current origin. No same-quarter split.
    const train=rows.filter(r=>r.q<q),test=rows.filter(r=>r.q===q);
    const model=trainModels(train);
    if(!model)continue;
    const scored=test.map(model);
    predictions.push(...scored);
    folds.push({q,train:train.length,...metrics(scored)});
  }
  return {folds,predictions,...metrics(predictions)};
}

function metrics(rows){
  const score=k=>rows.length?mean(rows.map(r=>(r[k]-r.y)**2)):null;
  return {n:rows.length,firms:new Set(rows.map(r=>r.firm)).size,
    rate:score('rate'),history:score('history'),full:score('full')};
}

const fmt=n=>Number.isFinite(n)?n.toFixed(4):'—';
export function renderBacktest(data,table){
  const inputs=examples(data,true,true),strict=inputs.filter(r=>r.y!==null),replay=examples(data,false);
  const forecast=researchForecast(inputs);
  const live=evaluate(strict),demo=evaluate(replay);
  const line=(name,m)=>[name,m.n,m.firms,fmt(m.rate),fmt(m.history),fmt(m.full)];
  const observed=fields.slice(4).map((feature,i)=>[feature,...[strict,replay].map(rows=>rows.filter(r=>Number.isFinite(r.x[i+4])).length)]);
  const detail=(name,res)=>res.folds.map(f=>line(name+' · '+label(f.q+1),f));
  return '<h3>Posting wave backtest</h3>'+
    '<p>A wave means at least five more observed ads and 25% growth next quarter. Lower Brier scores mean smaller probability errors. The three methods use the same test cases.</p>'+
    (live.n?'':'<p class="strip warn">Insufficient evidence recorded on time. Historical replay uses later imports and cannot establish predictive accuracy.</p>')+
    table(['Evidence','Tests','Employers','Prior rate','Ads and season','Combined'],[line('As recorded',live),line('Historical replay',demo)])+
    (forecast.length?'<details><summary>Research estimates for '+label(qid(data.cutoff))+' · unvalidated</summary>'+
       table(['Employer','Ads and season','Combined'],forecast.map(r=>[r.firm,fmt(r.history),fmt(r.full)]))+'</details>':
       '<p>Current-quarter estimates withheld until enough timely records are available.</p>')+
    '<p>Training expands each quarter. At least 20 prior cases, three periods and three examples of each outcome are required. Missing quarters are skipped. No predictions are published here.</p>'+
    '<details><summary>Test quarters and input coverage</summary>'+
    table(['Outcome quarter','Tests','Employers','Prior rate','Ads and season','Combined'],[...detail('Recorded',live),...detail('Replay',demo)])+
    '<details><summary>Inspect historical replay cases</summary>'+
    table(['Employer','Quarter','Ads and season','Combined','Observed wave'],demo.predictions.map(r=>
      [r.firm,label(r.q+1),fmt(r.history),fmt(r.full),r.y?'Yes':'No']))+'</details>'+
    '<p>Cases with each input before training thresholds. Regional figures require a majority of ads in one covered county. Missing inputs receive the training average.</p>'+
    table(['Input','As recorded','Replay'],observed)+'</details>';
}
