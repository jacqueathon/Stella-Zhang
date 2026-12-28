import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('motion media queries do not swallow the workspace theme or dashboard layout', () => {
  // This sheet uses plain rules. Track enclosing blocks so a forgotten brace
  // cannot silently make later rules conditional on a motion preference.
  const css = readFileSync(new URL('../dist/atlas-design.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [];
  for (const [, selector, brace] of css.matchAll(/([^{}]*)([{}])/g)) {
    if (brace === '}') {
      assert.ok(blocks.length, 'Unexpected closing brace');
      blocks.pop();
      continue;
    }
    if (blocks.some(s=>s.includes('prefers-reduced-motion'))) {
      assert.doesNotMatch(selector, /:root|^\s*@media|^\s*\.motion-deck\s*$/);
    }
    blocks.push(selector);
  }
  assert.deepEqual(blocks, []);
});
