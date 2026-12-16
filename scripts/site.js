// SplatPipe site. Two small jobs:
//   1. the top bar gets a hairline once you scroll
//   2. updates.json (newest first) fills the Updates page, the "latest" box on Home and the version labels
// To publish an update you only edit updates.json. Nothing else on the site needs to change.
(() => {
  const nav = document.querySelector('.nav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('is-scrolled', scrollY > 4);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // the tutorial plays muted while on screen (browsers block autoplay with sound); its thumbnail covers it when stopped
  const tutorial = document.querySelector('[data-tutorial]');
  if (tutorial) {
    const video = tutorial.querySelector('video');
    const thumb = tutorial.querySelector('button');
    let auto = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    let leaving = false;
    video.addEventListener('playing', () => { thumb.hidden = true; });
    video.addEventListener('pause', () => {
      if (video.seeking) return;
      if (!leaving) auto = false;                      // the visitor paused it, so leave it paused
      leaving = false;
      thumb.hidden = false;
    });
    thumb.addEventListener('click', () => { video.muted = false; video.play(); });
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (auto) video.play().catch(() => {}); }
      else if (!video.paused) { leaving = true; video.pause(); }
    }, { threshold: 0.5 }).observe(tutorial);
  }

  // one prominent download per device: the App Store on iPhone, iPad and iPod, the Windows installer elsewhere
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (apple) {
    const get = document.querySelector('[data-get]');
    if (get) {
      const store = get.querySelector('[data-os="apple"]'), win = get.querySelector('[data-os="windows"]');
      get.querySelector('[data-os="mac"]')?.remove();   // a phone or iPad cannot install the Mac app
      store.classList.replace('btn-secondary', 'btn-primary');
      win.classList.replace('btn-primary', 'btn-secondary');
      get.prepend(store);
    }
    const navGet = document.querySelector('.nav-links a.btn');
    if (navGet) navGet.href = 'https://apps.apple.com/us/app/splatpipe/id6756151582';
  }

  // on a Mac the disk image is the main download
  if (!apple && /Macintosh/.test(navigator.userAgent)) {
    const get = document.querySelector('[data-get]');
    const mac = get?.querySelector('[data-os="mac"]'), win = get?.querySelector('[data-os="windows"]');
    if (mac && win) { mac.classList.replace('btn-secondary', 'btn-primary'); win.classList.replace('btn-primary', 'btn-secondary'); get.prepend(mac); }
  }

  // "How it works" shows one device at a time, starting with the visitor's own
  const how = document.querySelector('[data-how]');
  if (how) {
    const show = (name) => {
      how.querySelectorAll('[data-show]').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.show === name)));
      document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
    };
    how.addEventListener('click', (e) => { const t = e.target.closest('[data-show]'); if (t) show(t.dataset.show); });
    show(!apple && /Windows/.test(navigator.userAgent) ? 'windows' : 'apple');
  }

  const targets = {
    latest: document.getElementById('latest'),
    all: document.getElementById('releases'),
  };
  const versionLabels = document.querySelectorAll('[data-version]');
  if (!targets.latest && !targets.all && !versionLabels.length) return;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const when = (iso) => {
    const d = new Date(`${iso}T00:00:00`);
    return isNaN(d) ? iso : d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  function release(r, isLatest) {
    const row = el('article', 'release');
    row.setAttribute('aria-label', r.label || `Version ${r.version}`);

    const meta = el('div', 'release-meta');
    meta.append(el('p', 'release-ver', r.label || `Version ${r.version}`), el('p', 'release-date', when(r.date)));
    if (r.app) meta.append(el('p', 'release-date', r.app));
    if (isLatest) meta.append(el('span', 'badge', 'Latest'));

    const body = el('div', 'release-body');
    if (r.title) body.append(el('h2', null, r.title));
    if (r.notes?.length) {
      const ul = el('ul');
      for (const n of r.notes) ul.append(el('li', null, n));
      body.append(ul);
    }
    if (r.video) {
      const v = el('video', 'release-video');
      v.controls = true; v.preload = 'metadata'; v.playsInline = true;
      v.src = r.video;
      if (r.poster) v.poster = r.poster;
      body.append(v);
    } else if (/^[\w-]{11}$/.test(r.youtube || '')) {
      const f = el('iframe', 'release-video');
      f.src = `https://www.youtube-nocookie.com/embed/${r.youtube}`;
      f.title = `SplatPipe ${r.version} video`;
      f.loading = 'lazy';
      f.allowFullscreen = true;
      f.allow = 'fullscreen; picture-in-picture; encrypted-media';
      body.append(f);
    }
    row.append(meta, body);
    return row;
  }

  fetch('updates.json')
    .then((r) => r.json())
    .then(({ releases = [] }) => {
      if (!releases.length) return;
      const windows = releases.find((r) => !r.app) || releases[0];   // the download button is the Windows installer
      versionLabels.forEach((n) => { n.textContent = windows.version; });
      targets.latest?.replaceChildren(release(releases[0], true));
      targets.all?.replaceChildren(...releases.map((r, i) => release(r, i === 0)));
    })
    .catch(() => { /* the pages still read fine without it */ });
})();
