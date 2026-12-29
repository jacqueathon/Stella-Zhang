import test from 'node:test';
import assert from 'node:assert/strict';
import {artwork} from '../dist/hydra-intel-art.mjs';

const employers = ['Rocket Lab', 'Figma', 'SpaceX', 'Reddit', 'DoorDash', 'True Anomaly',
  'Anduril Industries', 'Action Property Management', 'Scale AI', 'Hadrian'];

test('the ten Intel briefs have distinct illustrations and three shared section icons', () => {
  const icons = new Set();
  for (const kind of ['industry', 'analyst', 'noir', 'work', 'hiring', 'revenue', 'ask']) {
    const variants = new Set(employers.map(company => artwork(company, kind)));
    assert.equal(variants.size, ['hiring', 'revenue', 'ask'].includes(kind) ? 1 : 10);
    for (const svg of variants) {
      assert.match(svg, /^<svg [^>]*viewBox="0 0 \d+ \d+"[^>]*>[\s\S]+<\/svg>$/);
      assert.doesNotMatch(svg, /<\/?(?!(?:svg|title|g|path|circle|rect|ellipse)\b)[a-z]+|\b(?:on\w+|href|id|style)\s*=|url\s*\(/i);
      if (kind === 'analyst') assert.match(svg, /<title>Wall Street Hissy/);
      if (kind === 'noir') assert.match(svg, /<title>Private Eye Hissy/);
      icons.add(svg);
    }
  }
  assert.equal(icons.size, 43);
});

test('unknown Intel art keys never inject SVG or resolve inherited properties', () => {
  for (const invalid of [null, undefined, {}, ['Rocket Lab'], ['noir'], 'rocket lab', '__proto__',
    'constructor', 'toString', '<svg onload="alert(1)">']) {
    assert.equal(artwork(invalid, 'hiring'), '');
    assert.equal(artwork(invalid, 'analyst'), '');
    assert.equal(artwork('Rocket Lab', invalid), '');
  }
});
