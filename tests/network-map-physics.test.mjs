import test from 'node:test';
import assert from 'node:assert/strict';
import {edgePoint, linkGeometry, resolveCollisions, bubbleRadius, bubblePadding} from '../dist/network-map-physics.mjs';

const near = (a, b, tol = .5) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
const pill = (x, y, w = 140, h = 44) => ({shape: 'pill', x, y, w, h});
const root = {shape: 'circle', x: 0, y: 0, r: 39, root: true, fixed: true};

test('links attach to the outline of circles and pills, not their centres', () => {
  const p = edgePoint(root, 3, 4);
  near(Math.hypot(p.x, p.y), 39);
  const right = edgePoint(pill(0, 0), 1, 0);
  near(right.x, 70); near(right.y, 0);                 // rounded end, straight out
  const up = edgePoint(pill(0, 0), 0, -1);
  near(up.x, 0); near(up.y, -22);                       // flat top
  const steep = edgePoint(pill(0, 0), 1, -1);           // 45 degrees still exits the flat top
  near(steep.y, -22); near(steep.x, 22);
  const shallow = edgePoint(pill(0, 0), 4, -1);         // a shallow angle exits the rounded end
  near(Math.hypot(shallow.x - 48, shallow.y), 22, .01);
  assert.ok(shallow.x > 48);
});

test('curves leave along the axis of travel and bow on diagonals', () => {
  const side = linkGeometry(root, pill(400, 0));
  near(side.from.x, 39); near(side.to.x, 330);
  near(side.c1.y, 0); near(side.c2.y, 0);               // horizontal S stays level
  assert.ok(side.c1.x > side.from.x && side.c2.x < side.to.x);
  const stacked = linkGeometry(root, pill(0, 300));
  near(stacked.c1.x, 0); near(stacked.c2.x, 0);         // vertical S stays upright
  const diag = linkGeometry(root, pill(300, 300));
  const mid = {x: (diag.from.x + diag.to.x) / 2, y: (diag.from.y + diag.to.y) / 2};
  const control = {x: (diag.c1.x + diag.c2.x) / 2, y: (diag.c1.y + diag.c2.y) / 2};
  assert.ok(Math.hypot(control.x - mid.x, control.y - mid.y) > 10, 'diagonal links bow');
  const far = linkGeometry(root, pill(900, 0));
  assert.ok(far.width < side.width, 'longer links taper');
});

test('collisions push free nodes out of bubble space; fixed nodes and the root stay', () => {
  const dragged = {...pill(100, 0), fixed: true};
  const a = {...pill(140, 10)}, b = {...pill(150, 60)}, c = {...pill(10, 10)};
  const nodes = [root, dragged, a, b, c];
  resolveCollisions(nodes, {iterations: 40, bounds: {width: 5000, height: 5000}});
  assert.deepEqual([root.x, root.y], [0, 0]);
  assert.deepEqual([dragged.x, dragged.y], [100, 0]);
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const m = nodes[i], n = nodes[j];
    if (m.fixed && n.fixed) continue;
    const gap = Math.hypot(m.x - n.x, m.y - n.y) - (bubbleRadius(m) + bubbleRadius(n) + bubblePadding);
    assert.ok(gap > -1, `nodes ${i} and ${j} still overlap by ${-gap}`);
  }
});

test('nodes pushed toward an edge are kept inside the canvas', () => {
  const dragged = {...pill(80, 300), fixed: true};
  const squeezed = pill(20, 300);
  resolveCollisions([dragged, squeezed], {bounds: {width: 800, height: 600}});
  assert.ok(squeezed.x - squeezed.w / 2 >= 0);
});

test('a node pinned between a dragged node and the root is never left covering the root', () => {
  const label = {shape: 'pill', x: 0, y: 50, w: 90, h: 30, root: true, fixed: true};
  const dragged = {...pill(-120, 10), fixed: true};
  const pinched = pill(-60, 0);
  resolveCollisions([root, label, dragged, pinched], {iterations: 12, bounds: {width: 5000, height: 5000}});
  for (const anchor of [root, label]) {
    const gap = Math.hypot(pinched.x - anchor.x, pinched.y - anchor.y) - (bubbleRadius(anchor) + bubbleRadius(pinched) + bubblePadding);
    assert.ok(gap > -0.01, `still covers the centre by ${-gap}`);
  }
});
