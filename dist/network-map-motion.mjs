// Startup-sequence mind map: motion and panning for the network mind map.
//
//  1. Intro  – the profile name fades and scales in at the centre of the canvas.
//  2. Spin   – after 1.2 s (or a click) the name spins 360° on a spring while every
//              letter except the initials folds away, landing on the root node.
//  3. Bloom  – industries spring out from the root, then people from their industry,
//              each with its Bezier link drawing in.
// After that the canvas can be dragged to pan. "Replay intro" and "Recenter" sit in
// the corner. Nothing here changes saved data. Installed once by app.mjs.

import {mapPan, introTitle} from './network-map.mjs';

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

export function installNetworkMapMotion({document: doc, window: win}) {
  // Without a DOM observer (for example in the app-level tests) there is nothing to animate.
  if (!doc?.addEventListener) return {play() {}};
  const reduced = () => win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const narrow = () => win?.matchMedia?.('(max-width: 760px)').matches;
  const running = new WeakMap();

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
    if (control.dataset.action === 'map-replay') return play(canvas, {replay: true});
    running.get(canvas)?.cancel();
    mapPan.x = 0; mapPan.y = 0;
    const stage = canvas.querySelector('.netmap-stage');
    stage.animate([{transform: stage.style.transform}, {transform: 'translate(0px,0px)'}], {duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)'});
    stage.style.transform = 'translate(0px,0px)';
  });

  // --- Drag to pan ----------------------------------------------------------
  // A drag can start on the background or on a node; if the pointer moves more than a
  // few pixels it is a pan, and the click that follows is swallowed so it doesn't open
  // or fold anything. Expanded cards, the summary window and the controls never pan.
  let drag = null, swallowClick = false;
  doc.addEventListener('pointerdown', e => {
    const canvas = e.target.closest?.('.netmap-canvas');
    if (!canvas || e.button !== 0 || narrow() || canvas.classList.contains('is-animating')) return;
    if (e.target.closest('.netmap-card, .netmap-tip, .netmap-controls, a, input')) return;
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
