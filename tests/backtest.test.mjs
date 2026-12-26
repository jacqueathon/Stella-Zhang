import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,examples,evaluate,renderBacktest,researchForecast} from '../dist/operations/forecasts/backtest.mjs';

const jobs=[['A','2025-01-01',null,9,9],['A','2025-04-01',null,20,20],['A','2025-07-01',null,25,25]];
const data={jobs,cutoff:'2025-10-01'};
const tx=(n,seen)=>['contracts','A','2025-01-01','one',seen,{net_cents:n}];

test('revision selection applies observation time before latest',()=>{
 const rows=[tx(3,'2025-03-01'),tx(40,'2025-07-01')];
 assert.equal([...snapshot(rows,8101,true).values()][0].value,3);
 assert.equal([...snapshot(rows,8101,false).values()][0].value,40);
});
test('late captures and gaps never count as timely zero',()=>{
 const late={...data,jobs:[...jobs.slice(0,2),[...jobs[2].slice(0,4),0]]};
 assert.equal(examples(late,true).length,0);
 assert.equal(examples(late,false)[0].y,1);
 assert.equal(examples({...data,jobs:jobs.slice(1)},false).length,0);
});
test('a wave requires both absolute and percentage growth',()=>{
 assert.equal(examples(data,true)[0].y,1);
 assert.equal(examples({...data,jobs:[...jobs.slice(0,2),['A','2025-07-01',null,24,24]]},true)[0].y,0);
});
test('SEC filing dates constrain replay and strict observations',()=>{
 const row=['sec','A','2025-01-31','acc','2025-07-01',{filed:'2025-07-01',duration:'quarter',usd:{Revenues:12}}];
 assert.equal(snapshot([row],8101,false).size,0);
 assert.equal(snapshot([row],8102,true).size,1);
});
test('no contract growth across changes of recipient',()=>{
 const prev=tx(50,'2024-02-10');prev[2]='2024-01-01';prev[3]='two';
 const d={...data,market:[prev,tx(100,'2025-02-01')]};
 assert.equal(examples(d,true)[0].x[4],null);
 prev[3]='one';
 assert.equal(examples(d,true)[0].x[4],1);
});
test('future or unreviewed news cannot affect features',()=>{
 const d={...data,events:[['A','2025-04-01','2025-07-01'],['A','2025-04-01',null]]};
 assert.equal(examples(d,true)[0].x[10],null);
 d.events.push(['A','2025-04-01','2025-05-01']);
 assert.ok(examples(d,true)[0].x[10]>0);
});
const rows=Array.from({length:40},(_,i)=>({firm:String(i%8),q:8000+Math.floor(i/8),x:[i%4,0,0,1,i%3],y:i%2}));
test('walk forward cannot learn same-quarter or future outcomes',()=>{
 const a=evaluate(rows),b=evaluate(rows.map(r=>r.q>=8003?{...r,y:1-r.y}:r));
 assert.equal(a.n,16);
 assert.deepEqual(a.predictions.slice(0,8).map(r=>r.full),b.predictions.slice(0,8).map(r=>r.full));
 assert.ok(a.full>=0&&a.full<=1);
});
test('open outcomes excluded from tests and withheld for sparse data',()=>{
 const open=examples(data,true,true).filter(r=>r.y===null);
 assert.equal(open.length,1);
 assert.equal(researchForecast(open).length,0);
 assert.equal(researchForecast([...rows,...open]).length,1);
 assert.equal(evaluate([...rows,...open]).n,16);
 assert.match(renderBacktest(data,()=>''),/withheld/);
});
