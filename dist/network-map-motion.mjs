// Startup-sequence mind map: motion and panning for the network mind map.
//
//  1. Intro  – the profile name fades and scales in at the centre of the canvas.
//  2. Spin   – after 1.2 s (or a click) the name spins 360° on a spring while every
//              letter except the initials folds away, landing on the root node.
//  3. Bloom  – industries spring out from the root, each with its Bezier link drawing in.
//              People stay folded until their industry is opened, then spring out from it.
// After that the canvas can be dragged to pan. "Replay intro" and "Recenter" sit in
// the corner. Nothing here changes saved data. Installed once by app.mjs.

import {mapView, mapPan, mapEdits, mapSize, introTitle, curve, resetMapEdits} from './network-map.mjs';
import {createMapPhysics, bubblePadding, bubbleRadius} from './network-map-physics.mjs';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

// Damped spring sampled at 60 fps. Returns progress values from 0 that settle at 1
// (overshooting a little first), so any property can follow the same spring.
export function springCurve({stiffness = 170, damping = 15, mass = 1, velocity = 0, step = 1 / 60, maxSeconds = 2.5} = {}) {
  const values = [0];
  let x = 0, v = velocity;
  for (let t = 0; t < maxSeconds; t += step) {
    const force = -stiffness * (x - 1) - damping * v;
    v += (force / mass) * step;
    x += v * step;
    values.push(x);
    if (Math.abs(x - 1) < 0.0008 && Math.abs(v) < 0.002) break;
  }
  values[values.length - 1] = 1;
  return {values, duration: (values.length - 1) * step * 1000};
}

// Keyframes that follow a spring between two numeric states.
export function springFrames(spring, frame) {
  const last = spring.values.length - 1;
  return spring.values.map((p, i) => ({...frame(p), offset: i / last, easing: 'linear'}));
}

const lerp = (a, b, p) => a + (b - a) * p;
const center = r => ({x: r.left + r.width / 2, y: r.top + r.height / 2});

export function installNetworkMapMotion({document: doc, window: win, rerender}) {
  // Without a DOM observer (for example in the app-level tests) there is nothing to animate.
  if (!doc?.addEventListener) return {play() {}};
  const reduced = () => win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const hissy = () => doc.documentElement?.dataset?.hsTheme === 'hissy';
  const narrow = () => !hissy() && win?.matchMedia?.('(max-width: 760px)').matches;
  const running = new WeakMap();
  const api = {};
  let swallowClick = false;

  // --- Startup sequence -----------------------------------------------------
  function play(canvas, {replay = false} = {}) {
    running.get(canvas)?.cancel();
    const stage = canvas.querySelector('.netmap-stage');
    let title = canvas.querySelector('.netmap-title');
    if (replay) {
      title?.remove();
      title = null;
      mapPan.x = 0; mapPan.y = 0;
      stage.style.transform = 'translate(0px,0px)';
    }
    const name = canvas.querySelector('.netmap-you-name')?.textContent || 'Your network';
    const initials = canvas.querySelector('.netmap-you-badge')?.textContent || '';
    if (!title) {
      canvas.insertAdjacentHTML('beforeend', introTitle(name, initials, esc));
      title = canvas.querySelector('.netmap-title');
    }
    canvas.removeAttribute('data-intro');
    if (hissy() && win.matchMedia('(max-width:760px)').matches) {
      mapView.zoom = Math.max(.3,Math.min(1,canvas.clientWidth/stage.offsetWidth,canvas.clientHeight/stage.offsetHeight));
      drawCamera(canvas);
      title.remove(); finish(canvas); return;
    }
    if (reduced()) { title.remove(); finish(canvas); return; }

    const badge = stage.querySelector('.netmap-you-badge');
    const youLabel = stage.querySelector('.netmap-you-label');
    const branches = [...stage.querySelectorAll('.netmap-branch')];
    const animations = [];
    let cancelled = false, spinStarted = false, timer = 0, skip = null;
    const track = a => (animations.push(a), a);
    const control = {cancel() { cancelled = true; clearTimeout(timer); canvas.removeEventListener('click', skip, true); for (const a of animations) a.cancel(); title.remove(); finish(canvas); }};
    running.set(canvas, control);
    canvas.classList.add('is-animating');

    // Everything in the map waits, hidden, until the bloom reaches it.
    const hidden = [badge, youLabel, ...branches, ...stage.querySelectorAll('.netmap-person-wrap, .netmap-link')];
    for (const el of hidden) el.style.opacity = '0';

    // Phase 1: fade and scale in.
    track(title.animate([{opacity: 0, transform: 'translate(-50%,-50%) scale(.82)'}, {opacity: 1, transform: 'translate(-50%,-50%) scale(1)'}],
      {duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both'}));

    // Phase 2 starts after 1.2 s, or straight away on a click.
    skip = e => { if (!spinStarted) { e.preventDefault(); e.stopPropagation(); spin(); } };
    canvas.addEventListener('click', skip, true);
    timer = setTimeout(spin, 1200);

    function spin() {
      if (spinStarted || cancelled) return;
      spinStarted = true;
      clearTimeout(timer);
      canvas.removeEventListener('click', skip, true);
      const from = title.getBoundingClientRect();
      const target = badge.getBoundingClientRect();
      const start = center(from), end = center(target);
      // Title is centred on the canvas with translate(-50%,-50%); move it onto the badge.
      const dx = end.x - start.x, dy = end.y - start.y;
      const spring = springCurve({stiffness: 120, damping: 13});
      title.classList.add('is-spinning');
      // Letters after each initial fold away while it spins.
      for (const rest of title.querySelectorAll('i')) {
        track(rest.animate([{maxWidth: `${rest.offsetWidth + 1}px`, opacity: 1}, {maxWidth: '0px', opacity: 0}],
          {duration: spring.duration * .45, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards'}));
      }
      track(title.querySelector('small').animate([{opacity: 1}, {opacity: 0}], {duration: 220, fill: 'forwards'}));
      const scaleEnd = Math.min(1.25, target.width / Math.max(from.height, 1) * 1.15);
      track(title.animate(springFrames(spring, p => ({
        transform: `translate(-50%,-50%) translate(${lerp(0, dx, Math.min(p, 1))}px,${lerp(0, dy, Math.min(p, 1))}px) rotate(${360 * p}deg) scale(${lerp(1, scaleEnd, Math.min(p, 1))})`,
      })), {duration: spring.duration, fill: 'forwards'}));
      // The real root node takes over as the spin settles.
      setTimeout(() => {
        if (cancelled) return;
        const rootSpring = springCurve({stiffness: 260, damping: 14});
        badge.style.opacity = '';
        track(badge.animate(springFrames(rootSpring, p => ({transform: `scale(${lerp(.4, 1, p)})`})), {duration: rootSpring.duration}));
        track(title.animate([{opacity: 1}, {opacity: 0}], {duration: 180, fill: 'forwards'})).finished.then(() => title.remove()).catch(() => {});
        bloom();
      }, spring.duration * .62);
    }

    // Phase 3: branches, then people, spring out with their links drawing in.
    function bloom() {
      const root = center(badge.getBoundingClientRect());
      // Links keep a constant on-screen width (non-scaling stroke), so dashes are in screen
      // pixels: measure each curve's length on screen and draw it in from its start.
      const svg = stage.querySelector('.netmap-lines');
      const vb = svg.viewBox.baseVal, sb = svg.getBoundingClientRect();
      const scale = Math.hypot(sb.width / vb.width, sb.height / vb.height) / Math.SQRT2;
      const growLink = (path, delay) => {
        if (!path) return;
        const length = Math.ceil(path.getTotalLength() * scale) + 2;
        path.style.opacity = '';
        track(path.animate([{strokeDasharray: `${length} ${length}`, strokeDashoffset: length}, {strokeDasharray: `${length} ${length}`, strokeDashoffset: 0}],
          {duration: 520, delay, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards'}));
      };
      const springOut = (el, from, delay) => {
        const to = center(el.getBoundingClientRect());
        const s = springCurve({stiffness: 190, damping: 15});
        const base = getComputedStyle(el).transform === 'none' ? '' : 'translate(-50%,-50%) ';
        el.style.opacity = '';
        return track(el.animate(springFrames(s, p => ({
          transform: `${base}translate(${lerp(from.x - to.x, 0, p)}px,${lerp(from.y - to.y, 0, p)}px) scale(${lerp(.3, 1, Math.min(p, 1.08))})`,
          opacity: Math.min(1, p * 2.2),
        })), {duration: s.duration, delay, fill: 'backwards'}));
      };
      youLabel.style.opacity = '';
      track(youLabel.animate([{opacity: 0, transform: 'translateY(6px)'}, {opacity: 1, transform: 'none'}], {duration: 380, delay: 120, fill: 'backwards'}));
      let last = 0;
      branches.forEach((branch, i) => {
        const delay = 80 + i * 110;
        growLink(stage.querySelector(`[data-link-branch="${CSS.escape(branch.dataset.industry)}"]`), delay - 40);
        springOut(branch, root, delay);
        const from = center(branch.getBoundingClientRect());
        const group = stage.querySelector(`#${CSS.escape(branch.getAttribute('aria-controls'))}`);
        [...(group?.querySelectorAll('.netmap-person-wrap') || [])].forEach((wrap, j) => {
          const d = delay + 300 + j * 90;
          growLink(stage.querySelector(`[data-link-for="${CSS.escape(wrap.dataset.personId)}"]`), d - 60);
          springOut(wrap, from, d);
          last = Math.max(last, d);
        });
        last = Math.max(last, delay);
      });
      timer = setTimeout(() => { if (!cancelled) { running.delete(canvas); finish(canvas); } }, last + 900);
    }
  }

  function finish(canvas) {
    canvas.classList.remove('is-animating');
    for (const el of canvas.querySelectorAll('.netmap-stage [style*="opacity"]')) el.style.opacity = '';
    // Once the bloom has landed, attach curves to node edges and clear any overlaps.
    canvas.dataset.settled = '1';
    setTimeout(() => settle(canvas), 0);
  }

  // Start the sequence whenever a freshly rendered map asks for it.
  const startPending = () => {
    for (const canvas of doc.querySelectorAll('.netmap-canvas[data-intro="pending"]')) play(canvas);
  };
  const Observer = win?.MutationObserver ?? globalThis.MutationObserver;
  if (Observer && doc.body) new Observer(startPending).observe(doc.body, {childList: true, subtree: true});

  // Keep depth separate from the stage transform used for panning and hit testing.
  const resetDepth = canvas => {
    canvas.style.removeProperty('--look-x');
    canvas.style.removeProperty('--look-y');
  };
  doc.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons || !mapView.depth ||
        doc.documentElement?.dataset?.hsTheme !== 'hissy') return;
    const canvas = e.target.closest?.('.netmap-canvas');
    if (!canvas || narrow() || reduced() || canvas.classList.contains('is-animating') ||
        e.target.closest('.netmap-controls,.netmap-card,.netmap-tip')) return;
    const box = canvas.getBoundingClientRect();
    canvas.style.setProperty('--look-x', ((e.clientX-box.left)/box.width*2-1).toFixed(3));
    canvas.style.setProperty('--look-y', ((e.clientY-box.top)/box.height*2-1).toFixed(3));
  }, {passive:true});
  doc.addEventListener('pointerout', e => {
    const canvas = e.target.closest?.('.netmap-canvas');
    if (canvas && !canvas.contains(e.relatedTarget)) resetDepth(canvas);
  });

  // --- Controls -------------------------------------------------------------
  doc.addEventListener('click', e => {
    const toggle = e.target.closest?.('.netmap-depth');
    if (toggle) {
      mapView.depth = !mapView.depth;
      toggle.setAttribute('aria-pressed', String(mapView.depth));
      resetDepth(toggle.closest('.netmap-canvas'));
      return;
    }
    const control = e.target.closest?.('[data-action="map-replay"], [data-action="map-recenter"]');
    const canvas = typeof control?.closest === 'function' ? control.closest('.netmap-canvas') : null;
    if (!canvas || !['map-replay', 'map-recenter'].includes(control.dataset?.action)) return;
    resetDepth(canvas);
    if (control.dataset.action === 'map-replay') {
      // Restore removed industries, put every node back and replay the startup spin.
      running.get(canvas)?.cancel();
      resetMapEdits();
      if (rerender) return rerender();
      return play(canvas, {replay: true});
    }
    running.get(canvas)?.cancel();
    mapPan.x = 0; mapPan.y = 0;
    const stage = canvas.querySelector('.netmap-stage');
    mapView.zoom = hissy() ? Math.max(.3, Math.min(1,canvas.clientWidth/stage.offsetWidth,canvas.clientHeight/stage.offsetHeight)) : 1;
    if (!reduced() && mapView.zoom===1) stage.animate([{transform: stage.style.transform}, {transform: 'translate(0px,0px)'}], {duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)'});
    drawCamera(canvas);
  });

  // --- Drag industries, trash zone ------------------------------------------
  // First-level nodes (industries) move with the pointer; the curve to the root and the
  // curves to their people are recomputed on every move. Dropping one on the trash can
  // pulls it, its people and its links in, then hides it for this session.
  const toUnits = (stage, clientX, clientY) => {
    const r = stage.getBoundingClientRect();
    return {x: (clientX - r.left) * mapSize.width / r.width, y: (clientY - r.top) * mapSize.height / r.height};
  };
  const rootPoint = () => ({x: mapSize.width / 2, y: mapSize.height / 2});
  const pct = (v, total) => `${(v / total * 100).toFixed(3)}%`;
  const pieces = (stage, branch) => {
    const industry = branch.dataset.industry;
    const group = stage.querySelector(`#${CSS.escape(branch.getAttribute('aria-controls'))}`);
    const people = [...(group?.querySelectorAll('.netmap-person-wrap') || [])];
    return {
      industry, group, people,
      rootLink: stage.querySelector(`[data-link-branch="${CSS.escape(industry)}"]`),
      leafLinks: people.map(p => stage.querySelector(`[data-link-for="${CSS.escape(p.dataset.personId)}"]`)),
    };
  };
  function placeBranch(stage, branch, x, y, parts = pieces(stage, branch)) {
    // People travel with their industry, keeping the same offset from it.
    const shiftX = x - +branch.dataset.x, shiftY = y - +branch.dataset.y;
    for (const p of parts.people) {
      const px = +p.dataset.x + shiftX, py = +p.dataset.y + shiftY;
      p.dataset.x = px; p.dataset.y = py;
      p.style.left = pct(px, mapSize.width);
      p.style.top = pct(py, mapSize.height);
    }
    branch.dataset.x = x; branch.dataset.y = y;
    branch.style.left = pct(x, mapSize.width);
    branch.style.top = pct(y, mapSize.height);
    parts.rootLink?.setAttribute('d', curve(rootPoint(), {x, y}));
    parts.people.forEach((p, i) => parts.leafLinks[i]?.setAttribute('d', curve({x, y}, {x: +p.dataset.x, y: +p.dataset.y})));
  }
  const overTrash = (trash, e, node) => {
    const t = trash.getBoundingClientRect();
    const pad = 14;
    const inside = e.clientX > t.left - pad && e.clientX < t.right + pad && e.clientY > t.top - pad && e.clientY < t.bottom + pad;
    if (inside) return true;
    const n = node.getBoundingClientRect();
    return !(n.right < t.left || n.left > t.right || n.bottom < t.top || n.top > t.bottom);
  };
  function announce(canvas, text) {
    const status = canvas.querySelector('#netmapStatus');
    if (status) status.textContent = text;
  }

  function trashBranch(canvas, branch) {
    const stage = canvas.querySelector('.netmap-stage');
    const trash = canvas.querySelector('.netmap-trash');
    const parts = pieces(stage, branch);
    const t = trash.getBoundingClientRect();
    const target = toUnits(stage, t.left + t.width / 2, t.top + t.height / 2);
    const startBranch = {x: +branch.dataset.x, y: +branch.dataset.y};
    const startPeople = parts.people.map(p => ({x: +p.dataset.x, y: +p.dataset.y}));
    const finish = () => {
      mapEdits.removed.add(parts.industry);
      mapEdits.positions.delete(parts.industry);
      for (const el of [branch, parts.group, parts.rootLink, ...parts.leafLinks]) el?.remove();
      trash.classList.remove('is-armed', 'is-swallowing');
      canvas.classList.remove('is-node-front');
      announce(canvas, `${parts.industry} removed from the map. Replay / Reset brings it back.`);
      setTimeout(() => settle(canvas), 0);
      if (!stage.querySelector('.netmap-branch') && !canvas.querySelector('.netmap-empty')) {
        canvas.insertAdjacentHTML('beforeend', '<p class="netmap-empty">Every industry is in the trash. Use Replay / Reset to bring them back.</p>');
      }
      const next = stage.querySelector('.netmap-branch');
      if (doc.activeElement === doc.body || !doc.activeElement?.isConnected) (next || canvas.querySelector('[data-action="map-replay"]'))?.focus({preventScroll: true});
    };
    trash.classList.add('is-swallowing');
    canvas.classList.add('is-node-front');
    if (reduced()) return finish();
    // Pull the industry, its people and their curves into the can together.
    const duration = 460, t0 = performance.now();
    const ease = p => p * p * (2.4 * p - 1.4); // back-in: a small wind-up, then in
    const frame = now => {
      const p = Math.min(1, (now - t0) / duration);
      const k = Math.max(0, ease(p));
      const bx = lerp(startBranch.x, target.x, k), by = lerp(startBranch.y, target.y, k);
      branch.style.left = pct(bx, mapSize.width); branch.style.top = pct(by, mapSize.height);
      branch.style.transform = `translate(-50%,-50%) scale(${lerp(.86, .08, k)})`;
      branch.style.opacity = String(1 - k * .9);
      parts.rootLink?.setAttribute('d', curve(rootPoint(), {x: bx, y: by}));
      if (parts.rootLink) parts.rootLink.style.opacity = String(1 - k);
      parts.people.forEach((wrap, i) => {
        const px = lerp(startPeople[i].x, target.x, k), py = lerp(startPeople[i].y, target.y, k);
        wrap.style.left = pct(px, mapSize.width); wrap.style.top = pct(py, mapSize.height);
        wrap.style.transform = `translate(-50%,-50%) scale(${lerp(1, .05, k)})`;
        wrap.style.opacity = String(1 - k);
        parts.leafLinks[i]?.setAttribute('d', curve({x: bx, y: by}, {x: px, y: py}));
        if (parts.leafLinks[i]) parts.leafLinks[i].style.opacity = String(1 - k);
      });
      if (p < 1) win.requestAnimationFrame(frame); else finish();
    };
    win.requestAnimationFrame(frame);
  }

  // Any node drags: industries (their people come along) and individual people. A drag
  // starts after the pointer moves more than 5px, or right away after a short press and
  // hold; a quick click keeps its normal job (fold an industry, open a person's card).
  // While dragging, other nodes are pushed out of the dragged node's bubble space and
  // slide smoothly to open space; the root stays put and everything flows around it.
  const holdMs = 260;
  let nodeDrag = null;
  doc.addEventListener('pointerdown', e => {
    if (hissy() && e.pointerType === 'touch') return;
    const grip = e.target.closest?.('.netmap-branch, .netmap-person');
    const canvas = grip?.closest('.netmap-canvas');
    if (!canvas || e.button !== 0 || narrow() || canvas.classList.contains('is-animating')) return;
    if (e.target.closest('.netmap-card')) return;
    const stage = canvas.querySelector('.netmap-stage');
    const node = grip.matches('.netmap-branch') ? grip : grip.closest('.netmap-person-wrap');
    const d = {canvas, stage, node, grip, isBranch: node.matches('.netmap-branch'), trash: canvas.querySelector('.netmap-trash'),
      id: e.pointerId, px: e.clientX, py: e.clientY, moved: false, held: false, armed: false};
    d.holdTimer = setTimeout(() => { d.held = true; grip.classList.add('is-held'); }, holdMs);
    nodeDrag = d;
  }, true);

  function beginNodeDrag(d, e) {
    clearTimeout(d.holdTimer);
    d.moved = true;
    d.physics = createMapPhysics(d.canvas);
    d.key = d.physics.keyOf(d.node);
    // The group that follows the pointer: an industry with its people, or one person.
    d.group = [d.key];
    if (d.isBranch) {
      const group = d.stage.querySelector(`#${CSS.escape(d.node.getAttribute('aria-controls'))}`);
      for (const wrap of group?.querySelectorAll('.netmap-person-wrap') || []) d.group.push(`person:${wrap.dataset.personId}`);
    }
    d.start = new Map(d.group.map(k => [k, {x: d.physics.node(k).x, y: d.physics.node(k).y}]));
    d.fixed = new Set(d.group);
    d.canvas.classList.add('is-dragging-node', 'is-node-front');
    if (!d.isBranch) d.canvas.classList.add('is-dragging-person');
    d.node.classList.add('is-dragging');
    d.grip.classList.remove('is-held');
    d.canvas.setPointerCapture?.(e.pointerId);
    const tip = doc.getElementById('netmapTip');
    if (tip) tip.hidden = true;
    startPhysicsLoop(d);
  }

  // Each frame: work out where displaced nodes should be, then ease them part of the way
  // there, so pushed nodes slide instead of jumping. The dragged group is placed exactly.
  function startPhysicsLoop(d) {
    const step = () => {
      if (!d.physics) return;
      const free = d.physics.nodes.filter(n => !n.root && !d.fixed.has(n.key));
      const before = new Map(free.map(n => [n, {x: n.x, y: n.y}]));
      d.physics.relax(d.fixed);
      let motion = 0;
      for (const [n, p] of before) {
        const tx = n.x, ty = n.y;
        n.x = p.x + (tx - p.x) * .32; n.y = p.y + (ty - p.y) * .32;
        motion += Math.abs(tx - n.x) + Math.abs(ty - n.y);
      }
      d.physics.clearRoot();
      d.physics.draw();
      if (nodeDrag === d || motion > .4) d.frame = win.requestAnimationFrame(step);
      else finishPhysics(d);
    };
    d.frame = win.requestAnimationFrame(step);
  }

  function finishPhysics(d) {
    // Remember where everything ended up for this session (re-renders keep it).
    for (const n of d.physics.nodes) {
      if (n.root || !n.el) continue;
      const pos = {x: +n.el.dataset.x, y: +n.el.dataset.y};
      if (n.key.startsWith('branch:')) mapEdits.positions.set(n.key.slice(7), pos);
      else {
        const group = n.el.closest('.netmap-leaves');
        const branch = group && d.canvas.querySelector(`[aria-controls="${CSS.escape(group.id)}"]`);
        mapEdits.people.set(n.key.slice(7), {...pos, branch: branch ? {x: +branch.dataset.x, y: +branch.dataset.y} : null});
      }
    }
    d.physics = null;
  }

  doc.addEventListener('pointermove', e => {
    const d = nodeDrag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < (d.held ? 1 : 5)) return;
      beginNodeDrag(d, e);
    }
    // Place the dragged group exactly under the pointer (no easing, no lag), keeping it
    // on the canvas and outside the root's bubble.
    const {width, height} = d.physics.bounds();
    const lead = d.physics.node(d.key), start = d.start.get(d.key);
    let x = start.x + dx/mapView.zoom, y = start.y + dy/mapView.zoom;
    // The root (badge and its name) is anchored; the dragged node flows around it.
    for (const fixedKey of ['root', 'root-label']) {
      const obstacle = d.physics.node(fixedKey);
      if (!obstacle) continue;
      const rx = x - obstacle.x, ry = y - obstacle.y, dist = Math.hypot(rx, ry) || 1;
      const min = bubbleRadius(obstacle) + bubbleRadius(lead) + bubblePadding;
      if (dist < min) { x = obstacle.x + rx / dist * min; y = obstacle.y + ry / dist * min; }
    }
    x = Math.max(lead.w / 2 + 6, Math.min(width - lead.w / 2 - 6, x));
    y = Math.max(lead.h / 2 + 6, Math.min(height - lead.h / 2 - 6, y));
    let ox = x - start.x, oy = y - start.y;
    // People travelling with a dragged industry must clear the root too: nudge the whole
    // group out until none of its members sits inside the root's or the name's bubble.
    for (let pass = 0; pass < 6; pass++) {
      let nudged = false;
      for (const k of d.group) {
        const n = d.physics.node(k), s = d.start.get(k);
        if (!n || !s) continue;
        for (const fixedKey of ['root', 'root-label']) {
          const obstacle = d.physics.node(fixedKey);
          if (!obstacle) continue;
          const mx = s.x + ox - obstacle.x, my = s.y + oy - obstacle.y, dist = Math.hypot(mx, my) || 1;
          const min = bubbleRadius(obstacle) + bubbleRadius(n) + bubblePadding;
          if (dist < min) { ox += mx / dist * (min - dist); oy += my / dist * (min - dist); nudged = true; }
        }
      }
      if (!nudged) break;
    }
    for (const k of d.group) {
      const n = d.physics.node(k), s = d.start.get(k);
      if (n && s) { n.x = s.x + ox; n.y = s.y + oy; }
    }
    d.physics.draw();
    if (d.isBranch) {
      const armed = overTrash(d.trash, e, d.node);
      if (armed !== d.armed) {
        d.armed = armed;
        d.trash.classList.toggle('is-armed', armed);
        d.node.classList.toggle('is-doomed', armed);
      }
    }
  });
  const endNodeDrag = e => {
    const d = nodeDrag;
    if (!d || (e && e.pointerId !== d.id)) return;
    nodeDrag = null;
    clearTimeout(d.holdTimer);
    d.grip.classList.remove('is-held');
    d.canvas.classList.remove('is-dragging-node', 'is-dragging-person');
    d.node.classList.remove('is-dragging', 'is-doomed');
    // A press-and-hold that never moved still isn't a click.
    if (d.moved || d.held) { swallowClick = true; setTimeout(() => { swallowClick = false; }, 0); }
    if (!d.moved) return;
    const trashing = d.armed && e?.type === 'pointerup';
    if (!trashing) d.canvas.classList.remove('is-node-front');
    d.trash.classList.remove('is-armed');
    if (trashing) {
      win.cancelAnimationFrame(d.frame);
      d.physics = null;
      return trashBranch(d.canvas, d.node);
    }
    // Let go: the dragged group joins the rest, so the whole map relaxes into open space.
    // The loop keeps running until everything has settled, then saves positions.
    d.fixed = new Set();
  };
  doc.addEventListener('pointerup', endNodeDrag);
  doc.addEventListener('pointercancel', endNodeDrag);

  // Lay a freshly drawn map out with edge-attached curves, and nudge apart any nodes
  // that start inside each other's bubble (long names, moved industries, new nodes).
  function settle(canvas, {animate = true} = {}) {
    if (!canvas?.isConnected || narrow() || canvas.classList.contains('is-animating') || nodeDrag) return;
    const d = {canvas, physics: createMapPhysics(canvas), fixed: new Set()};
    if (!animate || reduced()) {
      d.physics.relax(d.fixed); d.physics.draw(); finishPhysics(d); return;
    }
    d.physics.draw();
    startPhysicsLoop(d);
  }
  const settleAll = () => { for (const c of doc.querySelectorAll('.netmap-canvas:not([data-intro])')) settle(c); };
  if (typeof win?.ResizeObserver === 'function') {
    let resizeTimer = 0;
    const ro = new win.ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(settleAll, 80); });
    const watch = () => { for (const c of doc.querySelectorAll('.netmap-canvas')) if (!c.dataset.watched) { c.dataset.watched = '1'; ro.observe(c); } };
    const Obs = win?.MutationObserver ?? globalThis.MutationObserver;
    if (Obs && doc.body) new Obs(() => { watch(); for (const c of doc.querySelectorAll('.netmap-canvas:not([data-settled]):not([data-intro])')) { if (c.classList.contains('is-animating')) continue; c.dataset.settled = '1'; settle(c, {animate: false}); } }).observe(doc.body, {childList: true, subtree: true});
  }
  api.settle = settle;

  // Someone opened an industry: its people spring out from it, with their links drawing in.
  api.open = industry => {
    const branch = doc.querySelector(`#contactMap .netmap-branch[data-industry="${CSS.escape(industry)}"]`);
    const canvas = branch?.closest('.netmap-canvas');
    if (!canvas || reduced() || narrow() || canvas.classList.contains('is-animating')) return;
    const stage = canvas.querySelector('.netmap-stage');
    const from = center(branch.getBoundingClientRect());
    const zoom = mapView.zoom;
    const spring = springCurve({stiffness: 190, damping: 17});
    pieces(stage, branch).people.forEach((wrap, i) => {
      const to = center(wrap.getBoundingClientRect()), delay = i * 60;
      // Ignore the pointer until it lands, so passing under the mouse doesn't open its summary.
      wrap.style.pointerEvents = 'none';
      const flight = wrap.animate(springFrames(spring, p => ({
        transform: `translate(-50%,-50%) translate(${lerp((from.x - to.x)/zoom, 0, p)}px,${lerp((from.y - to.y)/zoom, 0, p)}px) scale(${lerp(.3, 1, Math.min(p, 1.06))})`,
        opacity: Math.min(1, p * 2.2),
      })), {duration: spring.duration, delay, fill: 'backwards'});
      flight.onfinish = flight.oncancel = () => { wrap.style.pointerEvents = ''; };
      stage.querySelector(`[data-link-for="${CSS.escape(wrap.dataset.personId)}"]`)
        ?.animate([{opacity: 0}, {opacity: 0, offset: .35}, {}], {duration: 520, delay, fill: 'backwards'});
    });
  };

  // Keyboard: Delete or Backspace on a focused industry sends it to the trash.
  doc.addEventListener('keydown', e => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    const branch = e.target.closest?.('.netmap-branch');
    const canvas = branch?.closest('.netmap-canvas');
    if (!canvas || canvas.classList.contains('is-animating')) return;
    e.preventDefault();
    trashBranch(canvas, branch);
  });

  // Keep the point under the cursor (or midpoint of two fingers) stationary.
  // The graph, including its links, lives in a single scaled coordinate space.
  function drawCamera(canvas) {
    const stage = canvas.querySelector('.netmap-stage');
    const z = mapView.zoom;
    const limit = (value, size) => Math.max(-size*z*.6, Math.min(size*z*.6, value));
    mapPan.x = limit(mapPan.x, stage.offsetWidth);
    mapPan.y = limit(mapPan.y, stage.offsetHeight);
    stage.style.transform = `translate(${mapPan.x}px,${mapPan.y}px) scale(${z})`;
    const readout = canvas.querySelector('[data-zoom=reset]');
    if (!readout) return;
    readout.textContent = Math.round(z*100)+'%';
    canvas.style.setProperty('--landscape-zoom', String(1+Math.max(0,z-1)*.1));
    canvas.querySelector('.netmap-tip').hidden = true;
  }
  function zoomAt(canvas, factor, x=0, y=0) {
    const old = mapView.zoom;
    const z = Math.max(.3, Math.min(3, old*factor));
    mapPan.x = x - (x-mapPan.x)*z/old;
    mapPan.y = y - (y-mapPan.y)*z/old;
    mapView.zoom = z;
    drawCamera(canvas);
    return old !== z;
  }
  const cameraFor = target => hissy() && target.closest?.('.netmap-canvas');
  const busy = canvas => canvas.matches('.is-animating,.is-dragging-node,.is-panning');
  doc.addEventListener('click', e => {
    const button = e.target.closest?.('[data-zoom]');
    const canvas = button && cameraFor(button);
    if (!canvas) return;
    running.get(canvas)?.cancel();
    if (button.dataset.zoom === 'reset') canvas.querySelector('[data-action=map-recenter]').click();
    else zoomAt(canvas, button.dataset.zoom === 'in' ? 1.25 : .8);
  });
  doc.addEventListener('wheel', e => {
    const canvas = cameraFor(e.target);
    if (!canvas || e.ctrlKey || e.metaKey || !e.deltaY || e.target.closest('.netmap-tip,.netmap-card')) return;
    running.get(canvas)?.cancel();
    if (busy(canvas)) return;
    const rect = canvas.getBoundingClientRect();
    const delta = Math.max(-180, Math.min(180,e.deltaY*(e.deltaMode ? 16 : 1)));
    if (zoomAt(canvas, Math.exp(-delta*.002), e.clientX-rect.left-rect.width/2, e.clientY-rect.top-rect.height/2)) e.preventDefault();
  }, {passive:false});
  doc.addEventListener('keydown', e => {
    const canvas = cameraFor(e.target);
    if (!canvas || busy(canvas) || e.ctrlKey || e.metaKey || e.target.closest('.netmap-tip,.netmap-card')) return;
    if (e.key==='+' || e.key==='=') zoomAt(canvas,1.25);
    else if (e.key==='-') zoomAt(canvas,.8);
    else if (e.key==='Home') canvas.querySelector('[data-action=map-recenter]').click();
    else if (e.key==='ArrowUp') mapPan.y+=60;
    else if (e.key==='ArrowDown') mapPan.y-=60;
    else if (e.key==='ArrowLeft') mapPan.x+=60;
    else if (e.key==='ArrowRight') mapPan.x-=60;
    else return;
    e.preventDefault();
    drawCamera(canvas);
  });
  let gesture = null;
  function fingers(touches) {
    const [a,b=a] = touches;
    return {x:(a.clientX+b.clientX)/2, y:(a.clientY+b.clientY)/2, distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
  }
  doc.addEventListener('touchstart', e => {
    const canvas = cameraFor(e.target);
    if (!canvas || busy(canvas) || e.target.closest('.netmap-controls,.netmap-zoom,.netmap-tip,.netmap-card')) return;
    gesture = {canvas, last:fingers(e.touches), moved:e.touches.length>1};
  }, {passive:true});
  doc.addEventListener('touchmove', e => {
    if (!gesture || !gesture.canvas.isConnected || !e.touches.length) return;
    const {canvas,last} = gesture, next = fingers(e.touches);
    const rect = canvas.getBoundingClientRect();
    mapPan.x += next.x-last.x;
    mapPan.y += next.y-last.y;
    zoomAt(canvas, next.distance && last.distance ? next.distance/last.distance : 1,
      next.x-rect.left-rect.width/2,next.y-rect.top-rect.height/2);
    gesture.last = next;
    gesture.moved = true;
  }, {passive:true});
  const endTouch = e => {
    if (gesture && e.touches.length) gesture.last=fingers(e.touches);
    else {
      if (gesture?.moved) {
        swallowClick = true;
        setTimeout(()=>{swallowClick=false},0);
      }
      gesture=null;
    }
  };
  doc.addEventListener('touchend',endTouch);
  doc.addEventListener('touchcancel',endTouch);

  // --- Drag to pan ----------------------------------------------------------
  // A drag can start on the background or on a node; if the pointer moves more than a
  // few pixels it is a pan, and the click that follows is swallowed so it doesn't open
  // or fold anything. Expanded cards, the summary window and the controls never pan.
  let drag = null;
  doc.addEventListener('pointerdown', e => {
    const canvas = e.target.closest?.('.netmap-canvas');
    if (!canvas || e.button !== 0 || narrow() || canvas.classList.contains('is-animating')) return;
    if ((hissy() && e.pointerType === 'touch') || e.target.closest('.netmap-card, .netmap-tip, .netmap-controls, .netmap-zoom, .netmap-branch, .netmap-person, a, input')) return;
    drag = {canvas, stage: canvas.querySelector('.netmap-stage'), x: e.clientX, y: e.clientY, ox: mapPan.x, oy: mapPan.y, moved: false, id: e.pointerId};
  });
  doc.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.canvas.classList.add('is-panning');
      drag.canvas.setPointerCapture?.(e.pointerId);
      const tip = doc.getElementById('netmapTip');
      if (tip) tip.hidden = true;
    }
    mapPan.x = drag.ox + dx;
    mapPan.y = drag.oy + dy;
    drawCamera(drag.canvas);
  });
  const endDrag = () => {
    if (!drag) return;
    if (drag.moved) { swallowClick = true; setTimeout(() => { swallowClick = false; }, 0); }
    drag.canvas.classList.remove('is-panning');
    drag = null;
  };
  doc.addEventListener('pointerup', endDrag);
  doc.addEventListener('pointercancel', endDrag);
  doc.addEventListener('click', e => {
    if (swallowClick && e.target.closest?.('.netmap-canvas')) { e.preventDefault(); e.stopPropagation(); swallowClick = false; }
  }, true);

  api.play = play;
  return api;
}
