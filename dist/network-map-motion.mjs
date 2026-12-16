// Startup-sequence mind map: motion and panning for the network mind map.
//
//  1. Intro  – the profile name fades and scales in at the centre of the canvas.
//  2. Spin   – after 1.2 s (or a click) the name spins 360° on a spring while every
//              letter except the initials folds away, landing on the root node.
//  3. Bloom  – industries spring out from the root, then people from their industry,
//              each with its Bezier link drawing in.
// After that the canvas can be dragged to pan. "Replay intro" and "Recenter" sit in
// the corner. Nothing here changes saved data. Installed once by app.mjs.

import {mapPan, mapEdits, mapSize, introTitle, curve, resetMapEdits} from './network-map.mjs';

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
  const narrow = () => win?.matchMedia?.('(max-width: 760px)').matches;
  const running = new WeakMap();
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
    if (reduced()) { title.remove(); finish(canvas); return; }

    const you = stage.querySelector('.netmap-you');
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
  }

  // Start the sequence whenever a freshly rendered map asks for it.
  const startPending = () => {
    for (const canvas of doc.querySelectorAll('.netmap-canvas[data-intro="pending"]')) play(canvas);
  };
  const Observer = win?.MutationObserver ?? globalThis.MutationObserver;
  if (Observer && doc.body) new Observer(startPending).observe(doc.body, {childList: true, subtree: true});

  // --- Controls -------------------------------------------------------------
  doc.addEventListener('click', e => {
    const control = e.target.closest?.('[data-action="map-replay"], [data-action="map-recenter"]');
    const canvas = typeof control?.closest === 'function' ? control.closest('.netmap-canvas') : null;
    if (!canvas || !['map-replay', 'map-recenter'].includes(control.dataset?.action)) return;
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
    stage.animate([{transform: stage.style.transform}, {transform: 'translate(0px,0px)'}], {duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)'});
    stage.style.transform = 'translate(0px,0px)';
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

  let nodeDrag = null;
  doc.addEventListener('pointerdown', e => {
    const branch = e.target.closest?.('.netmap-branch');
    const canvas = branch?.closest('.netmap-canvas');
    if (!canvas || e.button !== 0 || narrow() || canvas.classList.contains('is-animating')) return;
    const stage = canvas.querySelector('.netmap-stage');
    nodeDrag = {canvas, stage, branch, trash: canvas.querySelector('.netmap-trash'), id: e.pointerId, sx: e.clientX, sy: e.clientY,
      ox: +branch.dataset.x, oy: +branch.dataset.y, moved: false, armed: false, parts: pieces(stage, branch)};
  }, true);
  doc.addEventListener('pointermove', e => {
    const d = nodeDrag;
    if (!d || e.pointerId !== d.id) return;
    const r = d.stage.getBoundingClientRect();
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      d.canvas.classList.add('is-dragging-node', 'is-node-front');
      d.branch.classList.add('is-dragging');
      d.canvas.setPointerCapture?.(e.pointerId);
      const tip = doc.getElementById('netmapTip');
      if (tip) tip.hidden = true;
    }
    // Map units, kept on the canvas so the node can't be lost off the edge.
    const x = Math.max(40, Math.min(mapSize.width - 40, d.ox + dx * mapSize.width / r.width));
    const y = Math.max(24, Math.min(mapSize.height - 24, d.oy + dy * mapSize.height / r.height));
    placeBranch(d.stage, d.branch, x, y, d.parts);
    const armed = overTrash(d.trash, e, d.branch);
    if (armed !== d.armed) {
      d.armed = armed;
      d.trash.classList.toggle('is-armed', armed);
      d.branch.classList.toggle('is-doomed', armed);
    }
  });
  const endNodeDrag = e => {
    const d = nodeDrag;
    if (!d || (e && e.pointerId !== d.id)) return;
    nodeDrag = null;
    d.canvas.classList.remove('is-dragging-node');
    d.branch.classList.remove('is-dragging', 'is-doomed');
    if (!d.moved) return;
    if (!(d.armed && e?.type === 'pointerup')) d.canvas.classList.remove('is-node-front');
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 0);
    if (d.armed && e?.type === 'pointerup') return trashBranch(d.canvas, d.branch);
    d.trash.classList.remove('is-armed');
    mapEdits.positions.set(d.parts.industry, {x: +d.branch.dataset.x, y: +d.branch.dataset.y});
  };
  doc.addEventListener('pointerup', endNodeDrag);
  doc.addEventListener('pointercancel', endNodeDrag);
  // Keyboard: Delete or Backspace on a focused industry sends it to the trash.
  doc.addEventListener('keydown', e => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    const branch = e.target.closest?.('.netmap-branch');
    const canvas = branch?.closest('.netmap-canvas');
    if (!canvas || canvas.classList.contains('is-animating')) return;
    e.preventDefault();
    trashBranch(canvas, branch);
  });

  // --- Drag to pan ----------------------------------------------------------
  // A drag can start on the background or on a node; if the pointer moves more than a
  // few pixels it is a pan, and the click that follows is swallowed so it doesn't open
  // or fold anything. Expanded cards, the summary window and the controls never pan.
  let drag = null;
  doc.addEventListener('pointerdown', e => {
    const canvas = e.target.closest?.('.netmap-canvas');
    if (!canvas || e.button !== 0 || narrow() || canvas.classList.contains('is-animating')) return;
    if (e.target.closest('.netmap-card, .netmap-tip, .netmap-controls, .netmap-branch, a, input')) return;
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
    const box = drag.canvas.getBoundingClientRect();
    mapPan.x = Math.max(-box.width * .6, Math.min(box.width * .6, drag.ox + dx));
    mapPan.y = Math.max(-box.height * .6, Math.min(box.height * .6, drag.oy + dy));
    drag.stage.style.transform = `translate(${mapPan.x}px,${mapPan.y}px)`;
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

  return {play};
}
