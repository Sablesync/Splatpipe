// SplatPipe gallery. Reads 4dgs/index.json and 3dgs/index.json and does two things:
//   1. fills every <ul data-cards> with portrait cards (Home: a shelf, Gallery: a grid)
//   2. on the Gallery page (data-viewer), a card opens that splat in a full-screen viewer.
//      The page address becomes gallery.html#<name>, so any splat can be linked to.
// To add a splat to the site, add it to one of the two index.json files. Nothing here changes.
const LISTS = ['4dgs/index.json', '3dgs/index.json'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CUBE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14 5v6l-6 3.5L2 11V5z"/><path d="M2 5l6 3.5L14 5M8 8.5v6"/></svg>';
const CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const PREV = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>';
const NEXT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>';

// 4D clips and 3D splats take turns, so the first cards are a mix
async function loadItems() {
  const groups = await Promise.all(LISTS.map(async (u) => {
    try { return ((await (await fetch(u)).json()).items || []).map((it) => ({ ...it, kind: /3dgs/.test(u) ? '3d' : '4d' })); }
    catch { return []; }
  }));
  const items = [];
  for (let i = 0, n = Math.max(0, ...groups.map((g) => g.length)); i < n; i++) for (const g of groups) if (g[i]) items.push(g[i]);
  return items;
}

const seconds = (it) => (/second/.test(it.status || '') ? it.status.split(' · ')[0].replace(/ seconds?/, ' s') : '');
const kindLabel = (it) => (it.kind === '3d' ? '3D' : `4D${seconds(it) ? ` · ${seconds(it)}` : ''}`);
const subLabel = (it) => String(it.status || '').replace(/ seconds?/, ' s').replace(' download', '');

function card(it, i) {
  const focus = it.focus ? ` style="object-position:${esc(it.focus)}"` : '';
  return `<li><a class="card" href="gallery.html#${esc(it.name)}" data-name="${esc(it.name)}">
  <img src="${esc(it.poster)}" alt="${esc(it.alt || it.title)}" width="1440" height="900" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async"${focus}>
  <span class="card-kind">${esc(kindLabel(it))}</span>
  <span class="card-body"><span class="card-title">${esc(it.title)}</span><span class="card-sub">${esc(subLabel(it))}</span></span>
  <span class="card-go">${CUBE}</span>
</a></li>`;
}

// ---------- the viewer ----------
let playerModule;
const loadPlayer = () => (playerModule ||= import('../4dgs/player.js?v=3'));

function initViewer(items) {
  const byName = new Map(items.map((it) => [it.name, it]));
  const root = document.createElement('div');
  root.className = 'viewer dark';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'viewer-title');
  root.innerHTML = `
  <div class="viewer-bar">
    <div class="viewer-head"><span class="viewer-kind"></span><h2 class="viewer-title" id="viewer-title"></h2></div>
    <div class="viewer-actions">
      <button type="button" class="viewer-btn" data-step="-1" aria-label="Previous" title="Previous (←)">${PREV}</button>
      <button type="button" class="viewer-btn" data-step="1" aria-label="Next" title="Next (→)">${NEXT}</button>
      <button type="button" class="viewer-btn viewer-close" aria-label="Close" title="Close (Esc)">${CLOSE}</button>
    </div>
  </div>
  <div class="viewer-stage"></div>`;
  document.body.append(root);
  const stage = root.querySelector('.viewer-stage');
  const built = new Map();            // name -> { article, player }, made once and reused
  let current = null, opener = null;

  const others = () => [...document.body.children].filter((n) => n !== root && n.tagName !== 'SCRIPT');
  const player = (name) => built.get(name)?.player;

  async function show(name, from) {
    const it = byName.get(name);
    if (!it) return hide();
    const opening = root.hidden;
    if (current && current !== it) player(current.name)?.teardown();
    current = it;
    if (opening) opener = from || document.activeElement;
    root.querySelector('.viewer-kind').textContent = kindLabel(it);
    root.querySelector('.viewer-title').textContent = it.title;
    document.title = `${it.title} · SplatPipe`;
    if (opening) {
      root.hidden = false;
      others().forEach((n) => { n.inert = true; });
      document.documentElement.classList.add('viewer-open');
      requestAnimationFrame(() => root.classList.add('is-open'));
      root.querySelector('.viewer-close').focus();
    }
    const mod = await loadPlayer();
    if (current !== it) return;       // they moved on while the player module loaded
    let entry = built.get(name);
    if (!entry) {
      const t = document.createElement('template');
      // the page does not scroll in the viewer, so the wheel zooms the scene
      t.innerHTML = mod.postHTML(it, 0).replace(' data-wheel="modifier"', ' data-spin="always" data-spin-speed="15"');
      const article = t.content.firstElementChild;
      entry = { article, player: new mod.Player(article.querySelector('[data-splat4d]')) };
      built.set(name, entry);
    }
    stage.replaceChildren(entry.article);
    entry.player.start().catch(() => {});
  }

  function hide() {
    if (root.hidden) return;
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    if (current) player(current.name)?.teardown();      // frees the graphics memory
    current = null;
    root.classList.remove('is-open');
    root.hidden = true;
    stage.replaceChildren();
    others().forEach((n) => { n.inert = false; });
    document.documentElement.classList.remove('viewer-open');
    document.title = 'Gallery · SplatPipe';
    opener?.focus?.({ preventScroll: true });
    opener = null;
  }

  const open = (name, from) => { history.pushState({ v: name }, '', `#${name}`); show(name, from); };
  const close = () => {
    if (history.state?.v) history.back();                 // we pushed the address: go back to the page as it was
    else { history.replaceState(null, '', location.pathname + location.search); hide(); }
  };
  const step = (d) => {
    const i = items.indexOf(current);
    const next = items[(i + d + items.length) % items.length];
    history.replaceState({ v: next.name }, '', `#${next.name}`);
    show(next.name);
  };

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a.card[data-name]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    open(a.dataset.name, a);
  });
  root.addEventListener('click', (e) => {
    if (e.target.closest('.viewer-close')) close();
    const s = e.target.closest('[data-step]');
    if (s) step(Number(s.dataset.step));
  });
  root.addEventListener('keydown', (e) => {
    const inPlayer = e.target.closest('.s4d-canvas, input');
    if (e.key === 'Escape') {
      if (document.fullscreenElement || stage.querySelector('.is-full')) return;      // that Esc leaves full screen
      e.preventDefault(); close();
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !inPlayer) {
      step(e.key === 'ArrowRight' ? 1 : -1);
    } else if (e.key === 'Tab') {                                                      // keep Tab inside the viewer
      const f = [...root.querySelectorAll('button, a[href], input, summary')].filter((n) => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
  });
  addEventListener('popstate', () => {
    const n = location.hash.slice(1);
    byName.has(n) ? show(n) : hide();
  });
  if (byName.has(location.hash.slice(1))) show(location.hash.slice(1));
}

const items = await loadItems();
for (const ul of document.querySelectorAll('[data-cards]')) {
  const n = Number(ul.dataset.limit) || items.length;
  ul.innerHTML = items.slice(0, n).map(card).join('');
}
if (document.querySelector('[data-cards][data-viewer]') && items.length) initViewer(items);

// pictures fade in as they arrive instead of popping in
const pics = [...document.querySelectorAll('[data-cards] img')];
for (const img of pics) {
  if (img.complete) img.classList.add('is-loaded');
  else img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
}
document.querySelectorAll('[data-cards]').forEach((ul) => ul.setAttribute('data-fade', ''));
await Promise.race([Promise.all(pics.slice(0, 6).map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]);
