import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalAtlas,regionalEvidence} from '../dist/regional-companies.mjs';
import {renderIntel,evidenceFor,waveSummary,listingBrief,timelineFor} from '../dist/intel.mjs';

const source=JSON.parse(readFileSync(new URL('../dist/atlas-data.json',import.meta.url)));
test('regional picker shows established employers, preserves the archive and supports filtering',()=>{
  const a=regionalAtlas(source);
  assert.equal(Object.keys(a.companies).length,28);
  assert.ok(source.companies.Harbinger && !a.companies.Harbinger && !a.companies.Anduril);
  assert.deepEqual(Object.keys(regionalAtlas(source,' spaCEX ').companies),['SpaceX']);
  assert.equal(new Set(regionalEvidence.map(e=>e.id)).size,regionalEvidence.length);
  for(const company of Object.keys(a.companies)){
    const html=renderIntel(a,{company});
    assert.ok(evidenceFor(a,company).length>0);
    assert.ok(html.includes('data-action="intel-evidence"'));
    assert.ok(html.indexOf('id="intelCompany"')<html.indexOf('intel-story'));
    assert.ok(html.indexOf('intel-story')<html.indexOf('hs-wave-summary'));
    assert.ok(html.indexOf('hs-wave-summary')<html.indexOf('regional-more'));
    assert.ok(html.includes('data-id="company:'+company+'"'));
    assert.ok(!html.includes('undefined'));
  }
});
test('only reviewed, calibrated local wave probabilities for the correct period are shown',()=>{
  const q={target:'local-wave-v1',year:2027,quarter:1,probability:0.42,reviewed:true,calibrated:true};
  const show=row=>waveSummary({experian:{1:row}},'Experian');
  assert.match(show(q),/42%/);
  assert.match(show({...q,probability:0}),/>0%</);
  for(const patch of [{target:'job'},{reviewed:false},{calibrated:false},{year:2026},{quarter:3},{probability:2}]){
    assert.doesNotMatch(show({...q,...patch}),/%/);
  }
  assert.equal((show(null).match(/aria-label="Unavailable"/g)||[]).length,4);
});

test('full timeline and dated, sourced announcements appear before quarters',()=>{
  const a=regionalAtlas(source);
  for(const [company,id] of [['Experian','FTC-2023'],['Match Group','FTC-2025'],['Rocket Lab','NASA-GDC'],['SpaceX','NASA-CRS35'],['PlayStation Global','CMA-2022']]){
    const html=renderIntel(a,{company});
    const item=timelineFor(evidenceFor(a,company)).find(e=>e.id===id);
    assert.equal(item.dateKind,'Published');
    assert.match(item.url,/^https:\/\/www\.(ftc\.gov|gov\.uk|nasa\.gov)\//);
    assert.ok(html.includes('From signals to your next move'));
    assert.ok(html.includes('class="intel-year"'));
    assert.ok(html.includes('Expand briefing'));
    assert.ok(html.includes('data-action="intel-latest"'));
    assert.ok(html.indexOf('data-id="'+id+'"')>0 && html.indexOf('data-id="'+id+'"')<html.indexOf('hs-wave-summary'));
  }
  const html=renderIntel(a,{company:'Naughty Dog'});
  assert.equal(html.match(/data-action="intel-evidence"/g).length,2);
});
test('recent role samples use Pacific scan dates and reject stale or missing data',()=>{
  const now=Date.parse('2026-12-25T04:00:00Z');
  const latest={observed:'2026-12-25T00:10:00Z',titles:[['Analyst',2],['Designer',1]]};
  const brief=listingBrief('Experian',latest,now);
  assert.equal(brief.observed,'2026-12-24');
  assert.match(brief.fact,/3 listings/);
  assert.equal(listingBrief('Experian',null,now),null);
  assert.equal(listingBrief('Experian',latest,now+48*3600000),null);
  assert.equal(listingBrief('Experian',latest,now-24*3600000),null);
});

test('Top companies has one labelled picker with the full list and no search field',()=>{
  const atlas=regionalAtlas(source);
  const html=renderIntel(atlas,{company:'The Trade Desk'});
  const picker=html.match(/<select[^>]*id="intelCompany"[^>]*>[\s\S]*?<\/select>/g);
  assert.equal(picker?.length,1);
  assert.match(picker[0],/aria-label="Choose a company"/);
  assert.equal(picker[0].match(/<option\b/g).length,Object.keys(atlas.companies).length);
  assert.match(picker[0],/<option selected>The Trade Desk<\/option>/);
  assert.doesNotMatch(html,/data-search="companies"|Search companies|Find a company/);
});

test('quarterly levels prefer reviewed probabilities, isolate companies and fail closed',()=>{
  const reviewed={target:'local-wave-v1',year:2027,quarter:1,probability:0,reviewed:true,calibrated:true};
  const sample={employer:'SpaceX',year:2027,quarter:2,probability:.76024,samples:9};
  const show=(rows,age=0)=>waveSummary({spacex:{1:reviewed}},'SpaceX',{as_of:new Date(Date.now()-age).toISOString(),rows});
  const html=show([sample,{...sample,quarter:1}]);
  assert.match(html,/>0%.*Validated/);
  assert.match(html,/>76%.*Experimental · Low confidence/);
  assert.equal(html.match(/Insufficient data/g).length,2);
  for(const patch of [{year:2026},{quarter:5},{employer:'Twitch'},{samples:0},{probability:-1},{probability:'0.5'},{probability:2}]){
    assert.doesNotMatch(show([{...sample,...patch}]),/Experimental/);
  }
  assert.doesNotMatch(show([sample,sample]),/Experimental/);
  assert.doesNotMatch(show([sample],73*3600000),/Experimental/);
  for(const name of Object.keys(regionalAtlas(source).companies)){
    const result=waveSummary({},name,{as_of:new Date().toISOString(),rows:[sample]});
    assert.equal(result.includes('76%'),name==='SpaceX');
  }
});

test('prospective grades require an issued forecast and follow the Pacific reporting year',()=>{
  const now=Date.parse('2027-10-01T08:00Z');
  const sample={employer:'SpaceX',year:2028,quarter:1,probability:.41,samples:120,validation:'prospective-v1'};
  const show=row=>waveSummary({},'SpaceX',{as_of:new Date(now).toISOString(),rows:[row]},'',now);
  assert.match(show(sample),/Experimental/);
  assert.match(show({...sample,issued_at:'2027-10-01T07:30Z'}),/41%.*Validated/);
  assert.doesNotMatch(show({...sample,issued_at:'2027-10-02T07:30Z'}),/Validated/);
});
