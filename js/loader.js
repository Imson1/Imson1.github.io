// First visit: a short count to 100 while the images of every page are fetched, so moving around is instant afterwards.
// Shown once per visit (browser tab). Skipped when the visitor prefers reduced motion.
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('loading')) return;

  const SHORTEST = 1400;  // the count never runs faster than this (ms)
  const LONGEST = 6000;   // slow connection: open anyway, the rest keeps loading in the background
  const sleep = ms => new Promise(done => setTimeout(done, ms));

  /* ---------- the curtain ---------- */
  const curtain = document.createElement('div');
  curtain.className = 'loader';
  curtain.setAttribute('role', 'progressbar');
  curtain.setAttribute('aria-label', 'Loading');
  curtain.innerHTML = '<p>Imson Sherma</p><p class="loader-count"><span>0</span></p>';
  const count = curtain.querySelector('span');
  const page = [...document.body.children].filter(el => el.tagName !== 'SCRIPT');
  page.forEach(el => { el.inert = true; });
  document.body.append(curtain);
  root.classList.replace('loading', 'loader-on');
  // No scrolling behind it
  for (const type of ['wheel', 'touchmove']) curtain.addEventListener(type, e => { e.preventDefault(); e.stopPropagation(); }, { passive: false });

  /* ---------- what to load ---------- */
  let total = 0, loaded = 0, listed = false;
  const kept = new Map(); // by address, so each picture is fetched once
  const track = promise => { total++; return promise.catch(() => {}).then(() => { loaded++; }); };

  const picture = ({ src, srcset = '', sizes = '' }) => {
    if (!src || kept.has(src)) return;
    const img = new Image();
    kept.set(src, img);
    // Same srcset and sizes as on the page, so the browser picks the same file
    return track(new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.sizes = sizes; img.srcset = srcset; img.src = src; }));
  };
  const pictures = doc => Promise.all([...doc.querySelectorAll('img')].map(img =>
    picture({ src: img.getAttribute('src'), srcset: img.getAttribute('srcset') || '', sizes: img.getAttribute('sizes') || '' })));

  const text = url => fetch(url).then(r => r.ok ? r.text() : Promise.reject(new Error(url)));
  const read = url => text(url).then(html => new DOMParser().parseFromString(html, 'text/html'));

  const clips = [];
  const playgroundWorks = async () => {
    const list = new Function(await text('playground-list.js') + '\nreturn playground')();
    const files = list.map(work => 'images/playground/' + encodeURIComponent(work.file));
    clips.push(...files.filter(f => /\.(mp4|webm)$/i.test(f)));
    await Promise.all(files.filter(f => !clips.includes(f)).map(src => picture({ src })));
  };

  const saveData = navigator.connection?.saveData;
  const everything = async () => {
    await Promise.all([track(document.fonts.ready), pictures(document)]); // this page first
    if (saveData) return;
    // Then every page the homepage links to
    const home = await read('index.html');
    const links = new Set([...home.querySelectorAll('a[href$=".html"]')].map(a => a.getAttribute('href')));
    const pages = await Promise.all([...links].map(url => read(url).catch(() => null)));
    const rest = Promise.all([home, ...pages.filter(Boolean)].map(pictures));
    const works = playgroundWorks().catch(() => {});
    listed = true;
    await Promise.all([rest, works]);
  };

  /* ---------- count, then lift ---------- */
  let complete = false;
  everything().catch(() => {}).then(() => { complete = true; });

  const counted = new Promise(done => {
    const start = performance.now();
    let shown = 0, last = start;
    const tick = now => {
      const time = now - start;
      const share = complete || time > LONGEST ? 1 : Math.min(loaded / Math.max(total, 1), listed ? 0.95 : 0.2);
      const goal = Math.min(share, time / SHORTEST);
      // Never backwards: finding more pictures only slows it down
      shown = Math.max(shown, shown + (goal - shown) * (1 - Math.exp(-(now - last) / 120)));
      last = now;
      const value = shown > 0.99 ? 100 : Math.floor(shown * 100);
      count.textContent = value;
      curtain.setAttribute('aria-valuenow', value);
      value === 100 ? done() : requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // js/motion.js waits for this before it starts the reveals
  window.pageShown = (async () => {
    await Promise.race([counted, sleep(LONGEST + 2000)]);
    await sleep(200);
    const out = { duration: 700, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' };
    curtain.querySelectorAll('p').forEach((p, i) => p.animate({ transform: ['none', 'translateY(-3rem)'], opacity: [1, 0] }, { ...out, duration: 400, delay: i * 60 }));
    const lift = curtain.animate({ transform: ['none', 'translateY(-100%)'] }, { duration: 1000, delay: 250, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
    Promise.race([lift.finished, sleep(1600)]).then(() => { curtain.remove(); root.classList.remove('loader-on'); });
    await sleep(700);
    page.forEach(el => { el.inert = false; });
    sessionStorage.setItem('loaded', '1');
    // Playground videos: fetched quietly afterwards, they never hold up the count
    if (!saveData) for (const href of clips) document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', as: 'video', href }));
  })();
})();
