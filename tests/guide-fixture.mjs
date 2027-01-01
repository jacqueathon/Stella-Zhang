import assert from 'node:assert/strict';

// The persistent career guide lives beside the replaceable dashboard.
export function insertGuide(where, html) {
  assert.equal(where, 'afterend');
  assert.match(html, /sj-chat/);
  this.nextElementSibling = {
    isConnected: true,
    remove() { this.isConnected = false; },
    addEventListener() {},
    toggleAttribute() {},
    querySelector: () => ({setAttribute() {}})
  };
}
