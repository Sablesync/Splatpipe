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
    row.setAttribute('aria-label', `Version ${r.version}`);

    const meta = el('div', 'release-meta');
    meta.append(el('p', 'release-ver', `Version ${r.version}`), el('p', 'release-date', when(r.date)));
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
      versionLabels.forEach((n) => { n.textContent = releases[0].version; });
      targets.latest?.replaceChildren(release(releases[0], true));
      targets.all?.replaceChildren(...releases.map((r, i) => release(r, i === 0)));
    })
    .catch(() => { /* the pages still read fine without it */ });
})();
