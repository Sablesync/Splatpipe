// Splat effect: a picture "trains" from big soft splats to fine ones, then the real thing takes over.
// Runs on each page as it opens, and (twice as fast) on a splat when it is opened or a view is picked.
(() => {
  const root = document.documentElement;
  const glowColour = document.currentScript?.dataset.glow;            // the page's top glow, if it has one
  const allowed = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return false;
    try { return localStorage.getItem('sp-motion') !== 'off'; } catch { return true; /* private window */ }
  };

  const region = document.createElement('style');                    // keeps the player's buttons above the effect
  region.textContent = '.splatting>.s4d-cover,.splatting>.s4d-tools,.splatting>.s4d-controls,.splatting>.s4d-menu-btn{z-index:2}.splat-region{position:absolute;left:0;top:0;width:100%;height:100%;z-index:1;pointer-events:none;border-radius:inherit;transition:opacity .18s ease-out}';
  region.textContent += '.splat-loading>.s4d-cover{display:grid;background:none;pointer-events:none}.splat-loading .s4d-bar,.splat-loading .s4d-start{display:none!important}.splat-loading .s4d-status{padding:6px 14px;border-radius:99px;background:rgb(0 0 0/.62);color:#fff;font-variant-numeric:tabular-nums}';
  document.head.append(region);

  const style = document.createElement('style');
  style.textContent = 'html.splat-in body>:not(.splat-canvas){opacity:0}html.splat-out body>:not(.splat-canvas){transition:opacity .36s ease-out}.splat-canvas{position:fixed;left:0;top:0;z-index:999;pointer-events:none;transition:opacity .36s ease-out}';
  // a link straight to one splat gets the effect on that splat instead (see the gallery)
  const page = allowed() && !(location.hash.length > 1 && location.pathname.includes('gallery'));
  if (page) {
    document.head.append(style);
    root.classList.add('splat-in');
  }

  let canvas, ended = !page, done;
  window.splatDone = new Promise((resolve) => { done = resolve; });   // 3D loading waits for this
  if (!page) done();
  const finish = () => {
    if (ended) return;
    ended = true;
    setTimeout(done, 380);
    root.classList.add('splat-out');
    root.classList.remove('splat-in');
    if (canvas) canvas.style.opacity = 0;
    setTimeout(() => { canvas?.remove(); style.remove(); root.classList.remove('splat-out'); }, 420);
  };
  const failsafe = page ? setTimeout(finish, 2600) : 0;                       // the page must never stay hidden
  for (const type of ['pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(type, finish, { once: true, passive: true });

  const inView = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const settled = () => [...document.querySelectorAll('.grid, .rail')].every((g) => g.children.length)
    && [...document.images].every((i) => i.complete || !inView(i.getBoundingClientRect()));

  // A flat copy of the first screen: boxes, pictures and words. The splats take their colours from it.
  function snapshot(w, h, bg) {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    if (glowColour) {
      const glow = x.createRadialGradient(w / 2, -120, 0, w / 2, -120, Math.max(w * 0.6, 520));
      glow.addColorStop(0, glowColour); glow.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = glow; x.fillRect(0, 0, w, h);
    }
    root.classList.remove('splat-in');                                // read the page as it will look
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.nodeType === 1) {
        const r = n.getBoundingClientRect();
        if (!inView(r)) continue;
        const s = getComputedStyle(n);
        if (!shown(n)) continue;
        const radius = Math.min(parseFloat(s.borderTopLeftRadius) * (s.borderTopLeftRadius.endsWith('%') ? r.width / 100 : 1) || 0, r.width / 2, r.height / 2);
        x.save();
        x.beginPath(); x.roundRect(r.left, r.top, r.width, r.height, radius);
        if (!/rgba\(.*, 0\)|transparent/.test(s.backgroundColor)) { x.fillStyle = s.backgroundColor; x.fill(); }
        const sw = n.naturalWidth || n.videoWidth, sh = n.naturalHeight || n.videoHeight;
        if ((n.tagName === 'IMG' || n.tagName === 'VIDEO') && sw && sh) {
          const k = Math.max(r.width / sw, r.height / sh);           // object-fit: cover
          x.clip();
          x.drawImage(n, r.left + (r.width - sw * k) / 2, r.top + (r.height - sh * k) / 2, sw * k, sh * k);
        }
        x.restore();
      } else if (n.data.trim() && n.parentElement.getClientRects().length) {
        if (!shown(n.parentElement)) continue;
        const s = getComputedStyle(n.parentElement);
        x.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        x.fillStyle = s.color; x.textBaseline = 'middle';
        for (const m of n.data.matchAll(/\S+/g)) {
          range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
          const r = range.getBoundingClientRect();
          if (inView(r)) x.fillText(m[0], r.left, r.top + r.height / 2, r.width);
        }
      }
    }
    root.classList.add('splat-in');
    return x.getImageData(0, 0, w, h).data;
  }
  const shown = (el) => el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;

  const sprites = new Map();                                        // one soft dot per colour
  function sprite(r, g, b) {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let s = sprites.get(key);
    if (s) return s;
    s = Object.assign(document.createElement('canvas'), { width: 48, height: 48 });
    const x = s.getContext('2d'), fill = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    fill.addColorStop(0, `rgba(${r},${g},${b},1)`); fill.addColorStop(0.45, `rgba(${r},${g},${b},.8)`); fill.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = fill; x.fillRect(0, 0, 48, 48);
    sprites.set(key, s);
    return s;
  }

  // One training stage: a jittered grid of ellipses, each lying along the nearest edge.
  function stage(data, w, h, step, bg) {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    const at = (px, py) => 4 * (Math.min(h - 1, Math.max(0, py | 0)) * w + Math.min(w - 1, Math.max(0, px | 0)));
    const light = (px, py) => { const i = at(px, py); return data[i] + 2 * data[i + 1] + data[i + 2]; };
    for (let gy = 0; gy < h + step; gy += step) {
      for (let gx = 0; gx < w + step; gx += step) {
        const px = gx + (Math.random() - 0.5) * step, py = gy + (Math.random() - 0.5) * step, i = at(px, py);
        const dx = light(px + step / 2, py) - light(px - step / 2, py), dy = light(px, py + step / 2) - light(px, py - step / 2);
        const edge = Math.hypot(dx, dy) > 60;
        const angle = edge ? Math.atan2(dy, dx) + Math.PI / 2 : Math.random() * Math.PI;
        const long = step * (edge ? 2.8 : 2.4), short = step * (edge ? 1.5 : 2);
        const cos = Math.cos(angle), sin = Math.sin(angle);
        x.setTransform(cos, sin, -sin, cos, px, py);
        x.drawImage(sprite(data[i], data[i + 1], data[i + 2]), -long / 2, -short / 2, long, short);
      }
    }
    return c;
  }

  const stagesFor = (data, w, h, bg) => (w < 700 ? [40, 20, 11, 6, 3.5] : [64, 32, 16, 9, 5]).map((step) => stage(data, w, h, step, bg));

  function train(x, stages, each, stopped, then) {
    x.globalAlpha = 1; x.drawImage(stages[0], 0, 0);
    const t0 = performance.now();
    let over = false;
    const end = () => { if (!over) { over = true; then(); } };
    const draw = (now) => {
      if (over || stopped()) return;
      const t = Math.max(0, now - t0) / each, n = Math.min(stages.length - 1, Math.floor(t));
      x.globalAlpha = 1; x.drawImage(stages[n], 0, 0);
      if (n < stages.length - 1) { x.globalAlpha = t - n; x.drawImage(stages[n + 1], 0, 0); }
      if (t < stages.length - 0.6) requestAnimationFrame(draw);
      else end();
    };
    requestAnimationFrame(draw);
    setTimeout(end, each * stages.length + 500);                      // in case frames stop (background tab)
  }

  // The effect inside one player. `source` is an image, a canvas copy of a frame, or a promise of one.
  const running = new WeakMap();
  window.splatReveal = (host, source) => {
    running.get(host)?.();
    if (!allowed() || !host.clientWidth) return Promise.resolve();
    const w = host.clientWidth, h = host.clientHeight;
    const bg = getComputedStyle(host).getPropertyValue('--s4d-bg').trim() || getComputedStyle(host).backgroundColor || '#0b0b0c';
    const over = Object.assign(document.createElement('canvas'), { className: 'splat-region', width: w, height: h });
    over.setAttribute('aria-hidden', 'true');
    const x = over.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);                         // covers the old picture at once
    host.classList.add('splatting');
    host.insertBefore(over, host.querySelector('.s4d-cover'));
    return new Promise((resolve) => {
      let gone = false;
      const end = () => {
        if (gone) return;
        gone = true;
        over.style.opacity = 0;
        setTimeout(() => { over.remove(); if (!host.querySelector('.splat-region')) host.classList.remove('splatting'); resolve(); }, 200);
      };
      running.set(host, end);
      setTimeout(end, 1800);
      Promise.resolve(source).then(async (pic) => {
        if (pic instanceof HTMLImageElement) await pic.decode();
        if (gone || !pic) return end();
        const flat = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const f = flat.getContext('2d', { willReadFrequently: true });
        f.fillStyle = bg; f.fillRect(0, 0, w, h);
        const sw = pic.naturalWidth || pic.width, sh = pic.naturalHeight || pic.height;
        const fit = pic instanceof HTMLImageElement && getComputedStyle(pic).objectFit === 'contain' ? Math.min : Math.max;
        const k = fit(w / sw, h / sh);
        f.drawImage(pic, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k);
        train(x, stagesFor(f.getImageData(0, 0, w, h).data, w, h, bg), 95, () => gone, end);
      }).catch(end);
    });
  };

  // The effect as a loading bar: the picture sharpens as far as the download has got, and is clear when it's ready.
  window.splatLoad = (host, poster) => {
    running.get(host)?.();
    if (!allowed() || !poster || !host.clientWidth) return null;
    const w = host.clientWidth, h = host.clientHeight;
    const bg = getComputedStyle(host).getPropertyValue('--s4d-bg').trim() || '#0b0b0c';
    const over = Object.assign(document.createElement('canvas'), { className: 'splat-region', width: w, height: h });
    over.setAttribute('aria-hidden', 'true');
    over.style.transitionDuration = '.45s';
    const x = over.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    host.classList.add('splatting', 'splat-loading');
    host.insertBefore(over, host.querySelector('.s4d-cover'));
    let stages, shown = 0, target = 0.35, ready = false, gone = false, last = performance.now();
    const drop = () => {
      over.remove();
      if (!host.querySelector('.splat-region')) host.classList.remove('splatting', 'splat-loading');
    };
    const cancel = () => { if (!gone) { gone = true; drop(); } };
    const reveal = () => {                                            // clear: hand over to the live splat
      if (gone) return;
      gone = true;
      host.classList.remove('splat-loading');
      over.style.opacity = 0;
      setTimeout(drop, 480);
    };
    running.set(host, cancel);
    const draw = (now) => {
      if (gone) return;
      // follow the download, but never jump: a cached file still takes about half a second to come clear
      shown = Math.min(target, shown + Math.min(50, Math.max(0, now - last)) / 90);
      last = now;
      const n = Math.min(stages.length - 1, Math.floor(shown));
      x.globalAlpha = 1; x.drawImage(stages[n], 0, 0);
      if (n < stages.length - 1) { x.globalAlpha = shown - n; x.drawImage(stages[n + 1], 0, 0); }
      if (ready && shown >= stages.length - 1) reveal();
      else requestAnimationFrame(draw);
    };
    const built = poster.decode().then(() => {
      if (gone) return;
      const flat = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const f = flat.getContext('2d', { willReadFrequently: true });
      const k = (getComputedStyle(poster).objectFit === 'contain' ? Math.min : Math.max)(w / poster.naturalWidth, h / poster.naturalHeight);
      f.fillStyle = bg; f.fillRect(0, 0, w, h);
      f.drawImage(poster, (w - poster.naturalWidth * k) / 2, (h - poster.naturalHeight * k) / 2, poster.naturalWidth * k, poster.naturalHeight * k);
      const data = f.getImageData(0, 0, w, h).data;
      stages = [...(w < 700 ? [56, 34, 21, 13, 8, 4.5] : [96, 58, 36, 22, 13, 7]).map((step) => stage(data, w, h, step, bg)), flat];
      target = Math.max(target, 0.35);
      last = performance.now();
      requestAnimationFrame(draw);
    }).catch(cancel);
    return {
      ready: built,
      progress: (p) => { target = Math.max(target, 0.35 + p * 4.65); },     // all downloaded: fine splats
      done: () => { ready = true; target = 6; setTimeout(reveal, 1500); },  // scene ready: fully sharp, then live
      cancel,
    };
  };

  async function run() {
    const started = performance.now();
    await Promise.race([document.fonts.ready, pause(300)]);
    while (!ended && !settled() && performance.now() - started < 700) await pause(40);
    if (ended) return;
    const w = root.clientWidth, h = innerHeight;
    let bg = getComputedStyle(document.body).backgroundColor;
    if (/rgba\(.*, 0\)|transparent/.test(bg)) bg = getComputedStyle(root).backgroundColor;
    if (/rgba\(.*, 0\)|transparent/.test(bg)) bg = '#fff';
    const data = snapshot(w, h, bg);
    canvas = Object.assign(document.createElement('canvas'), { className: 'splat-canvas', width: w, height: h });
    canvas.setAttribute('aria-hidden', 'true');
    const stages = stagesFor(data, w, h, bg);
    document.body.append(canvas);
    clearTimeout(failsafe);
    train(canvas.getContext('2d'), stages, 190, () => ended, finish);
  }

  const go = () => run().catch((err) => { console.warn('splat-in', err); finish(); });
  if (!page) return;
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', go, { once: true });
  else go();
})();
