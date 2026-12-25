import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalAtlas,regionalEvidence} from '../dist/regional-companies.mjs';
import {renderIntel,evidenceFor,waveSummary} from '../dist/intel.mjs';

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
