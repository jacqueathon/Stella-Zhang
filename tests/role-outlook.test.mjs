import assert from 'node:assert/strict';
import {focusFor,matchRole,quarterly,rating,rolePanel,prepDate,targetMonth} from '../dist/role-outlook.mjs';
import {careerFocuses} from '../dist/account/profile.mjs';
import {readFileSync} from 'node:fs';
const h=JSON.parse(readFileSync(new URL('../dist/role-history.json',import.meta.url)));
careerFocuses.slice(0,-1).forEach((focus,i)=>assert.equal(focusFor({focus}).id,i));
assert.equal(focusFor({roles:'Marketing Executive',focus:'Software & technology'}).id,0);
assert.equal(focusFor({experience:'Senior Marketing Communications Executive'}).id,0);
assert.equal(focusFor({focus:'Career exploration'}).id,-1);
assert.equal(matchRole('Corporate Communications Manager'),0);
assert.notEqual(matchRole('RF Communications Engineer'),0);
assert.equal(matchRole('Financial Analyst'),2);
assert.equal(matchRole('Software Engineer'),22);
assert.doesNotMatch(rolePanel('"><img>'),/<img/);
assert.equal((quarterly(h,'Unknown',2027).match(/class="pct"/g)||[]).length,4);
assert.equal(targetMonth({graduation:'2027-06'}),6);
assert.equal(prepDate(6),'April 2027');
assert.equal(prepDate(0),'October 2026');
assert.equal(targetMonth({graduation:'2027-06',availability:'2027-09'}),8);
const f={year:2027,quarter:3,reviewed:true,calibrated:true,target:'local-wave-v1',probability:0.7};
assert.equal(rating(f,2027,3),'High · 70%');
assert.match(quarterly({'anduril industries':{3:f}},'Anduril',2027),/High · 70%/);
for(const change of [{reviewed:false},{probability:-1},{quarter:1},{year:2026},{calibrated:false},{target:'new-local-ad'},{target:'hire'}])
 assert.equal(rating({...f,...change},2027,3),'Unrated');
import {assessment,breadth} from '../dist/role-outlook.mjs';
const ai={year:2027,quarter:3,method:'three-local-models-v1',target:'local-wave-v1',asOf:'2026-12-19',reviewed:true,direction:'Moderate',confidence:'Low',reason:'<img> Sample reason',limitation:'Coverage incomplete',evidence:'Sample only'};
assert.equal(breadth([['Software engineer',2],['Copywriter',1],['Brand Marketing',1],['Unmapped',8]]),2);
assert.ok(assessment(ai,2027,3));
for(const change of [{method:'single'},{reviewed:false},{quarter:1},{probability:0.5},{reason:'60%'},{confidence:'High'},{target:'new-local-ad'}])
 assert.equal(assessment({...ai,...change},2027,3),null);
const approved={'anduril industries':{3:ai}};
const markup=quarterly({},'Anduril Industries',2027,approved);
assert.match(markup,/AI outlook · low confidence/);
assert.doesNotMatch(markup,/<img>/);
assert.doesNotMatch(quarterly({'anduril industries':{3:f}},'Anduril Industries',2027,approved),/AI outlook/);

import {actionCard,activityCounts,timing} from '../dist/role-outlook.mjs';
const observed='2026-12-19T18:00:00Z';
const titles=[['Marketing director',1],['Brand manager',1],['Unmapped',2]];
const counts=activityCounts(titles);
assert.deepEqual(counts,{total:4,matched:2,functions:1,unknown:2});
const activity={...counts,employer:'X',observed,calculated:observed};
assert.match(actionCard({titles,observed},'X',0),/Review 2 matching ads/);
assert.match(actionCard({titles,observed},'X',22),/Ask about the next opening/);
assert.match(actionCard(null,'X',0),/unavailable/);
assert.match(actionCard({titles},'X',-1),/Choose your field/);
assert.doesNotMatch(actionCard({titles},'</textarea><img>',0),/<img>/);
assert.deepEqual(timing(null).shares,[15,34,43,8]);
assert.equal(timing({1:{kind:'sample',periods:[[2025,99,1,0]]}}).total,0);
const mixed=timing({2:{kind:'sample',periods:[[2026,17,2,1]]}});
assert.equal(mixed.total,17);
assert.ok(mixed.shares[1]>34);
assert.equal(mixed.shares.reduce((x,y)=>x+y),100);
assert.match(quarterly(null,'X',2027),/Regional plan/);
assert.doesNotMatch(quarterly(null,'X',2027),/Unrated/);
const daily={...activity,seasonal:{year:2027,quarters:{
  1:{kind:'observed',hits:0},2:{kind:'observed',hits:1},3:{kind:'observed',hits:2},
  4:{kind:'sample',periods:[[2025,2,2,0],[2026,26,4,4]]}
}}};
const seasonal=(data=daily,hist={},now=Date.parse(observed))=>quarterly(hist,'X',2027,{},data,now);
assert.match(seasonal(),/>Low<.*>Moderate<.*>High<.*Worth watching/s);
assert.equal(seasonal().match(/class="pct"/g).length,4);
assert.match(seasonal(),/Blended plan/);
assert.match(seasonal(daily,{},Date.parse(observed)+172800000),/Regional plan/);
assert.match(seasonal(daily,{x:{3:f}}),/High · 70%/);
assert.doesNotMatch(seasonal({...daily,employer:'Y'}),/data-season/);
assert.doesNotMatch(seasonal(daily,{},Date.parse(observed)+172800000),/data-season/);
daily.seasonal.quarters[4].periods=[[2025,10,3,3],[2025,26,4,4]];
assert.doesNotMatch(seasonal(),/Worth watching/);
