import test from 'node:test';
import assert from 'node:assert/strict';
import {requestStatus,timeline,probabilityText,build,matches,failure} from '../dist/operations/forecasts/model.mjs';

const checked='2026-12-25T12:00:00Z';
const periods=['2025-10','2026-01','2026-04','2026-07'].map(s=>({q:s+'-01',ads:1,changed:false}));
const company={name:'Test',archives:{'professional/board':4},sources:{site:3},periods};
const rows=[1,2,3,4].map(quarter=>({quarter,year:2027,employer:'Test',samples:10,probability:0,issued_at:checked}));
function status(c=company,r=rows,curated={},as_of=checked){
 return build({checked,companies:[c],outlook:{as_of,rows:r}},curated).companies[0];
}
test('zero is a valid estimate and a partial year stays partial',()=>{
 assert.equal(status().available,4);
 assert.equal(status().stage,'published');
 assert.equal(status(company,rows.slice(1)).stage,'partial');
 assert.equal(status(company,[]).stage,'ready');
});
test('a missing quarter takes precedence over changes and old estimates',()=>{
 const c=status({...company,periods:[{...periods[0],ads:null,changed:true},...periods.slice(1)]});
 assert.deepEqual(c.gaps,['Q4 2025']);
 assert.equal(c.stage,'collect');
 assert.equal(c.available,4);
 assert.ok(matches(c,{stage:'changed'}));
 assert.ok(!matches(c,{stage:'enough'}));
});
test('changed evidence with sufficient history is awaiting processing',()=>{
 const c=status({...company,periods:periods.map(p=>({...p,changed:true}))});
 assert.equal(c.stage,'process');
 assert.ok(matches(c,{source:'board',stage:'enough',company:'Test',level:'experimental'}));
 for(const wrong of [{company:'X'},{level:'validated'},{source:'none'},{stage:'published'}])assert.ok(!matches(c,wrong));
});
test('stale, malformed, ambiguous and unavailable results fail closed',()=>{
 for(const c of [status(company,rows,{},'2026-12-21'),status(company,[],null),status(company,[...rows,rows[0]]),status(company,[{...rows[0],probability:2}])]){
  assert.equal(c.stage,'check');
  assert.equal(c.quarters[0].level,'unknown');
 }
});
test('validated records require review and calibration or a prospective pass',()=>{
 const q={...rows[0],target:'local-wave-v1',reviewed:true,calibrated:true};
 const c=status(company,[{...rows[1],validation:'prospective-v1'}],{test:{1:q}});
 assert.deepEqual(c.quarters.map(x=>x.level),['validated','validated','missing','missing']);
 assert.equal(status(company,[],{test:{1:{...q,reviewed:false}}}).available,0);
});
test('Q4 rolls the forecast year in Pacific time',()=>{
 const year=checked=>build({companies:[],checked},{}).year;
 assert.equal(year('2027-10-01T06:59:00Z'),2027);
 assert.equal(year('2027-10-01T07:00:00Z'),2028);
});
test('source issues have actionable explanations',()=>{
 assert.match(failure('http-429'),/24 hours/);
 assert.match(failure('parse-invalid'),/format/);
});

test('display two decimal places without changing ties or treating gaps as zero',()=>{
 assert.deepEqual([0.46749,0.7479,0.46749,0,1,null,undefined,NaN].map(probabilityText),
  ['46.75%','74.79%','46.75%','0.00%','100.00%','—','—','—']);
});
test('three calendar years preserve unknown, ongoing and future quarters',()=>{
 const years=timeline('2026-04-01',[{q:'2024-07-01',ads:12},{q:'2026-04-01',ads:2}]);
 assert.deepEqual(years.map(y=>y.year),[2024,2025,2026]);
 assert.equal(years[0].quarters[2].ads,12);
 assert.deepEqual(years[2].quarters.map(q=>q.ads),[0,2,null,null]);
 assert.equal(years[2].quarters[1].current,true);
 assert.equal(timeline('2026-10-01',null)[0].quarters[0].ads,0);
 assert.deepEqual(timeline('2026-10-01',undefined),[]);
 assert.match(failure('parse-23514'),/constraint/);
});
test('missing captures, service failures and rate limits stay distinct',()=>{
 assert.match(requestStatus('empty'),/No match/);
 assert.match(requestStatus('http-504'),/unknown/);
 assert.match(requestStatus('http-429'),/24 hours/);
 assert.match(requestStatus('queued'),/Queued/);
});
