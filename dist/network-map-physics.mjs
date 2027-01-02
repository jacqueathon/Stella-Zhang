// Physics for the network mind map: edge-attached, angle-aware Bezier links and
// "bubble space" collision repulsion. Geometry works in screen pixels relative to the
// stage; the map's SVG and node positions use map units (mapSize), converted here.

import {mapSize} from './network-map.mjs';

export const bubblePadding = 24;

// --- Geometry (pure, testable) ---------------------------------------------

// Point on a node's outline in the direction (ux, uy) from its centre. Circles use
// their radius; pills (rounded rectangles whose ends are half-circles) are exact.
export function edgePoint(node, ux, uy) {
  const len = Math.hypot(ux, uy) || 1;
  ux /= len; uy /= len;
  if (node.shape === 'circle') return {x: node.x + ux * node.r, y: node.y + uy * node.r};
  const hw = node.w / 2, hh = node.h / 2;
  const straight = Math.max(0, hw - hh); // half-length of the flat top/bottom edges
  // Hit the flat top or bottom edge first?
  if (Math.abs(uy) > 1e-6) {
    const t = hh / Math.abs(uy);
    if (Math.abs(ux * t) <= straight) return {x: node.x + ux * t, y: node.y + uy * t};
  }
  // Otherwise the rounded end on the side we're heading toward: ray / circle intersection.
  const cx = node.x + Math.sign(ux || 1) * straight, cy = node.y;
  const ox = node.x - cx, oy = node.y - cy;
  const b = ox * ux + oy * uy, c = ox * ox + oy * oy - hh * hh;
  const t = -b + Math.sqrt(Math.max(0, b * b - c));
  return {x: node.x + ux * t, y: node.y + uy * t};
}

// Cubic Bezier between the facing edges of two nodes. The curve leaves along the main
// axis of travel: horizontal links make a sideways S, vertical links a vertical S, and
// diagonal links bow perpendicular to their direction. Tension grows with distance and
// the stroke tapers, so long links read lighter and looser.
export function linkGeometry(a, b, {baseWidth = 2.4} = {}) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const from = edgePoint(a, dx, dy);
  const to = edgePoint(b, -dx, -dy);
  const ex = to.x - from.x, ey = to.y - from.y;
  const dist = Math.hypot(ex, ey) || 1;
  const horizontal = Math.abs(dx) / (Math.abs(dx) + Math.abs(dy) || 1); // 1 = side by side, 0 = stacked
  const vertical = 1 - horizontal;
  const tension = Math.min(.58, .32 + dist / 1600);
  const angle = Math.atan2(dy, dx);
  const diagonal = Math.abs(Math.sin(2 * angle)); // 0 on the axes, 1 at 45 degrees
  const bow = dist * .13 * diagonal * (Math.sign(dx * dy) || 1);
  const px = -ey / dist, py = ex / dist;
  const c1 = {x: from.x + ex * tension * horizontal + px * bow, y: from.y + ey * tension * vertical + py * bow};
  const c2 = {x: to.x - ex * tension * horizontal + px * bow, y: to.y - ey * tension * vertical + py * bow};
  const width = Math.max(baseWidth * .55, baseWidth - dist / 520);
  return {from, c1, c2, to, width, dist};
}

// Collision radius: the circle that contains the node (a pill fits inside a circle as
// wide as it is), plus padding. Two nodes may not come closer than their radii plus
// one padding, so there is always clear space between them.
export const bubbleRadius = node => (node.shape === 'circle' ? node.r : Math.max(node.w, node.h) / 2);

// Push nodes apart so no two bubbles overlap. Fixed nodes (the root and whatever is being
// dragged) never move; free nodes slide out along the line between the two centres.
// Mutates x/y of free nodes, clamps them inside `bounds`, and returns how many moved.
export function resolveCollisions(nodes, {padding = bubblePadding, iterations = 8, bounds} = {}) {
  const moved = new Set();
  for (let pass = 0; pass < iterations; pass++) {
    let changed = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        if (a.fixed && b.fixed) continue;
        let dx = b.x - a.x, dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        const min = bubbleRadius(a) + bubbleRadius(b) + padding;
        if (dist >= min) continue;
        if (dist < .01) { dx = (i % 2 ? 1 : -1) * .7; dy = .7; dist = 1; } // exactly on top: pick a direction
        const push = min - dist, ux = dx / dist, uy = dy / dist;
        const shareA = a.fixed ? 0 : b.fixed ? 1 : .5;
        const shareB = 1 - shareA;
        if (shareA) { a.x -= ux * push * shareA; a.y -= uy * push * shareA; moved.add(a); }
        if (shareB) { b.x += ux * push * shareB; b.y += uy * push * shareB; moved.add(b); }
        changed = true;
      }
    }
    if (bounds) for (const n of nodes) if (!n.fixed) clampInto(n, bounds);
    // The root is anchored and wins every tie: whatever else happened this pass, no free
    // node is left inside the root's (or its name label's) bubble.
    for (const n of keepClearOfRoot(nodes, padding)) { moved.add(n); changed = true; }
    if (!changed) break;
  }
  return moved.size;
}

// Moves any free node that sits inside the root's bubble straight out of it.
// Returns the nodes it moved.
export function keepClearOfRoot(nodes, padding = bubblePadding) {
  const moved = [];
  for (const anchor of nodes) {
    if (!anchor.root) continue;
    for (const n of nodes) {
      if (n.fixed) continue;
      const dx = n.x - anchor.x, dy = n.y - anchor.y;
      const dist = Math.hypot(dx, dy) || 1;
      const min = bubbleRadius(anchor) + bubbleRadius(n) + padding;
      if (dist >= min) continue;
      n.x = anchor.x + dx / dist * min; n.y = anchor.y + dy / dist * min;
      moved.push(n);
    }
  }
  return moved;
}

function clampInto(node, {width, height}) {
  const hw = node.shape === 'circle' ? node.r : node.w / 2;
  const hh = node.shape === 'circle' ? node.r : node.h / 2;
  node.x = Math.max(hw + 6, Math.min(width - hw - 6, node.x));
  node.y = Math.max(hh + 6, Math.min(height - hh - 6, node.y));
}

const fmt = v => v.toFixed(1);
export function pathData({from, c1, c2, to}, sx, sy) {
  // Pixels -> map units (the SVG viewBox), per axis.
  const u = p => `${fmt(p.x / sx)} ${fmt(p.y / sy)}`;
  return `M${u(from)} C${u(c1)} ${u(c2)} ${u(to)}`;
}

// --- Live controller ---------------------------------------------------------

// Builds a physics view of one rendered map: every node with its size and position in
// stage pixels, and every link with the two nodes it joins. draw() writes positions
// and recomputed curves back to the DOM.
export function createMapPhysics(canvas) {
  const stage = canvas.querySelector('.netmap-stage');
  const svg = stage.querySelector('.netmap-lines');
  const byKey = new Map();
  let sx = 1, sy = 1;

  const keyOf = el => el.matches('.netmap-branch') ? `branch:${el.dataset.industry}` : `person:${el.dataset.personId}`;

  function measure() {
    // Solve collisions in unscaled stage pixels even when the camera is zoomed.
    const rect = stage.getBoundingClientRect();
    const zoom = stage.offsetWidth && rect.width ? rect.width / stage.offsetWidth : 1;
    const local = r => ({left:r.left/zoom, top:r.top/zoom, width:r.width/zoom, height:r.height/zoom});
    const box = local(rect);
    sx = box.width / mapSize.width;
    sy = box.height / mapSize.height;
    byKey.clear();
    const badge = stage.querySelector('.netmap-you-badge');
    if (badge) {
      const r = local(badge.getBoundingClientRect());
      byKey.set('root', {key: 'root', el: null, shape: 'circle', r: r.width / 2, x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, fixed: true, root: true});
    }
    // The name under the root is part of the centre too: nothing may cover it.
    const label = stage.querySelector('.netmap-you-label');
    if (label) {
      const r = local(label.getBoundingClientRect());
      byKey.set('root-label', {key: 'root-label', el: null, shape: 'pill', w: r.width, h: r.height, x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, fixed: true, root: true});
    }
    for (const el of stage.querySelectorAll('.netmap-branch, .netmap-person-wrap')) {
      const body = el.matches('.netmap-branch') ? el : el.querySelector('.netmap-person');
      if (!body) continue;
      const w = body.offsetWidth, h = body.offsetHeight;
      byKey.set(keyOf(el), {key: keyOf(el), el, shape: 'pill', w, h, x: +el.dataset.x * sx, y: +el.dataset.y * sy, fixed: false});
    }
    return api;
  }

  const links = () => {
    const out = [];
    for (const path of svg.querySelectorAll('[data-link-branch]')) {
      const to = byKey.get(`branch:${path.dataset.linkBranch}`);
      if (to && byKey.get('root')) out.push({path, a: byKey.get('root'), b: to, base: 2.6});
    }
    for (const path of svg.querySelectorAll('[data-link-for]')) {
      const person = byKey.get(`person:${path.dataset.linkFor}`);
      const group = person?.el.closest('.netmap-leaves');
      const branch = group && stage.querySelector(`[aria-controls="${CSS.escape(group.id)}"]`);
      const from = branch && byKey.get(`branch:${branch.dataset.industry}`);
      if (person && from) out.push({path, a: from, b: person, base: 1.7});
    }
    return out;
  };

  function draw() {
    for (const n of byKey.values()) {
      if (!n.el) continue;
      const ux = n.x / sx, uy = n.y / sy;
      n.el.dataset.x = fmt(ux); n.el.dataset.y = fmt(uy);
      n.el.style.left = `${(ux / mapSize.width * 100).toFixed(3)}%`;
      n.el.style.top = `${(uy / mapSize.height * 100).toFixed(3)}%`;
    }
    for (const link of links()) {
      const g = linkGeometry(link.a, link.b, {baseWidth: link.base});
      link.path.setAttribute('d', pathData(g, sx, sy));
      link.path.style.strokeWidth = g.width.toFixed(2);
    }
    return api;
  }

  const bounds = () => ({width: mapSize.width * sx, height: mapSize.height * sy});
  const api = {
    measure, draw,
    get nodes() { return [...byKey.values()]; },
    node: key => byKey.get(key),
    keyOf,
    // One relaxation pass; dragged nodes are fixed, the root always is.
    relax(fixedKeys = new Set()) {
      for (const n of byKey.values()) n.fixed = n.root || fixedKeys.has(n.key);
      return resolveCollisions([...byKey.values()], {bounds: bounds()});
    },
    bounds,
    // After easing, the shown positions still must not cover the anchored root.
    clearRoot() { return keepClearOfRoot([...byKey.values()]); },
    scale: () => ({sx, sy}),
  };
  return measure();
}
