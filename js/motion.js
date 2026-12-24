// Smooth scrolling (Lenis) and reveal effects. Skipped when the visitor prefers reduced motion.
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('motion')) return;

  // A skipped page fade is harmless: keep it out of the console
  for (const type of ['pageswap', 'pagereveal']) addEventListener(type, e => { for (const step of ['ready', 'finished']) e.viewTransition?.[step].catch(() => {}); });

  /* ---------- smooth scroll ---------- */
  let lenis;
  if (window.Lenis) {
    lenis = new Lenis({ lerp: 0.1, autoRaf: true, anchors: true });
  }

  // Arriving through "Next project": the title and opening images are already in place
  const arrived = sessionStorage.getItem('next') === location.pathname;
  sessionStorage.removeItem('next');
  const openingTiles = scope => {
    const tiles = [...scope.querySelector('.gallery').children];
    return tiles[0].classList.contains('wide') ? tiles.slice(0, 1) : tiles.slice(0, 2);
  };
  const inPlace = new Set(arrived ? [document.querySelector('.project h1'), ...openingTiles(document)] : []);

  /* ---------- reveals ---------- */
  const EXPO_OUT = 'cubic-bezier(.16,1,.3,1)';
  const shown = window.pageShown || Promise.resolve(); // the first visit starts behind js/loader.js
  const jobs = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      shown.then(jobs.get(target));
    }
  }, { rootMargin: '0px 0px -6% 0px' });
  const onEnter = (el, run) => { jobs.set(el, run); observer.observe(el); };

  // Animate from a starting style to the element's normal style
  const from = (el, start, duration, delay) => {
    Object.assign(el.style, start);
    return () => {
      const end = Object.fromEntries(Object.keys(start).map(k => [k, 'none']));
      for (const k in start) el.style[k] = '';
      el.animate([start, end], { duration, delay, easing: EXPO_OUT, fill: 'backwards' });
    };
  };

  // Text: wrap every word in a mask, then let the words rise into place
  const revealText = (el, delay = 0) => {
    if (inPlace.has(el)) return;
    const nodes = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const words = [];
    for (const node of nodes) {
      const out = document.createDocumentFragment();
      for (const part of node.data.split(/(\s+)/)) {
        if (!part.trim()) { if (part) out.append(' '); continue; }
        const mask = document.createElement('span'), word = document.createElement('span');
        mask.className = 'mask'; word.className = 'word';
        word.textContent = part;
        mask.append(word); out.append(mask); words.push(word);
      }
      node.replaceWith(out);
    }
    const step = Math.min(600 / words.length, 80);
    const runs = words.map((w, i) => from(w, { transform: 'translateY(120%)' }, 1700, delay + i * step));
    onEnter(el, () => runs.forEach(run => run()));
  };

  const all = (selector, fn) => document.querySelectorAll(selector).forEach(fn);

  all('.hero h1, .project h1, .contact h1, .index h2, .copy, .next-label', el => revealText(el));
  all('.lead, .reach a', el => revealText(el, 100));
  all('.bio', el => revealText(el, 200));
  all('.index ol a', (el, i) => revealText(el, 100 + i * 100));
  all('.next-title', el => revealText(el, 100));
  all('.more p, .more .name', (el, i) => revealText(el, 400 + i * 150));

  // Small pieces pop in one after another
  const pop = (group, items, delay = 0) => all(group, el => {
    const runs = [...(items ? el.querySelectorAll(items) : [el])].map((item, i) => from(item, { transform: 'scale(0)' }, 1200, delay + i * 80));
    onEnter(items ? el : el.parentElement, () => runs.forEach(run => run()));
  });
  pop('.avatar');
  pop('.actions', '.btn', 350);
  pop('.ball', null, 750);
  pop('.tags', 'li', 250);
  pop('.social', 'a', 300);

  // Mockups: the rounded frame opens outwards to its full edges while the picture inside settles back.
  // They wait until the image is well on screen, so the opening is seen.
  const frames = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      frames.unobserve(target);
      shown.then(jobs.get(target));
    }
  }, { rootMargin: '0px 0px -15% 0px' });
  // A frame only opens once its picture is there (or after 2.5s on a slow connection)
  const pictureReady = el => Promise.race([
    new Promise(done => setTimeout(done, 2500)),
    Promise.all([el, ...el.querySelectorAll('img, video')].map(media => {
      if (media.tagName === 'IMG') { media.loading = 'eager'; return media.decode().catch(() => {}); }
      if (media.tagName === 'VIDEO' && media.readyState < 2) return new Promise(done => media.addEventListener('loadeddata', done, { once: true }));
    })),
  ]);
  const openFrame = (el, watcher, delay = 0) => {
    el.style.visibility = 'hidden';
    jobs.set(el, async () => {
      await pictureReady(el);
      el.style.visibility = '';
      const timing = { duration: 2500, delay, easing: EXPO_OUT, fill: 'backwards' };
      el.animate({ clipPath: ['inset(24% 26% round 4rem)', 'inset(0% 0% round .5rem)'], transform: ['scale(1.2)', 'none'] }, timing);
      el.animate({ opacity: [0, 1] }, { duration: 500, delay, fill: 'backwards' });
    });
    watcher.observe(el);
  };
  all('.gallery', gallery => {
    let column = 0;
    for (const tile of gallery.children) {
      if (tile.classList.contains('wide')) column = 0;
      const delay = tile.classList.contains('wide') ? 0 : (column++ % 2) * 150;
      if (!inPlace.has(tile)) openFrame(tile, frames, delay);
    }
  });
  all('.works>div', (column, i) => column.querySelectorAll('img, video, .blank').forEach(tile => openFrame(tile, frames, i * 150)));
  all('.next-peek', el => openFrame(el, observer));

  root.classList.add('motion-ready');

  // Once the page is up, fetch the pictures further down too, so they are ready before you reach them
  if (!navigator.connection?.saveData) addEventListener('load', () => shown.then(() => all('img[loading=lazy]', img => { img.loading = 'eager'; })));

  /* ---------- Playground ball: bounces and spins while hovered, then settles ---------- */
  all('.ball', ball => {
    const link = ball.closest('a'), seams = ball.querySelector('.seams');
    const HEIGHT = 1.15, TIME = 620;            // top of a full bounce (em) and how long it takes (ms)
    const SETTLE = [0.5, 0.24, 0.1, 0.03];      // bounces after leaving, as a share of the full height
    const SPIN = 180;                           // degrees turned in a full bounce
    const settleTotal = SETTLE.reduce((sum, h) => sum + Math.sqrt(h), 0);
    let hovered = false, bouncing = false, step = 0, landed = 0, angle = 0, left = 0;

    // Only the lines turn, so the light stays on top. They look the same every half turn, so it stops on one.
    const spin = (by, duration) => {
      seams.animate({ transform: [`rotate(${angle}deg)`, `rotate(${angle + by}deg)`] }, { duration });
      angle += by;
      seams.style.transform = `rotate(${angle}deg)`;
    };

    const shape = (y, wide, tall) => `translateY(${-y}em) scale(${wide}, ${tall})`;
    const squash = power => shape(0, 1 + 0.28 * power, 1 - 0.3 * power);
    const stretch = power => shape(0.06 * power, 1 - 0.13 * power, 1 + 0.17 * power);

    const bounce = async () => {
      if (bouncing) return;
      bouncing = true;
      // From rest: crouch first, then jump
      await ball.animate({ transform: ['none', squash(0.8)] }, { duration: 110, easing: 'ease-out' }).finished;
      landed = 0.8;
      while (hovered || step < SETTLE.length) {
        if (hovered) step = 0;
        else if (step === 0) left = Math.ceil((angle + 100) / 180) * 180 - angle;
        const height = hovered ? 1 : SETTLE[step++];
        const power = Math.sqrt(height); // landing speed: lower bounces are softer and quicker
        const duration = Math.max(TIME * power, 170);
        spin(hovered ? SPIN : left * power / settleTotal, duration);
        await ball.animate([
          { offset: 0, transform: squash(landed), easing: 'ease-in' },
          { offset: 0.12, transform: stretch(power), easing: 'cubic-bezier(.33,.67,.67,1)' },
          { offset: 0.5, transform: shape(HEIGHT * height, 1, 1), easing: 'cubic-bezier(.33,0,.67,.33)' },
          { offset: 0.88, transform: stretch(power), easing: 'ease-out' },
          { offset: 1, transform: squash(power) },
        ], { duration }).finished;
        landed = power;
      }
      bouncing = false;
      ball.animate({ transform: [squash(landed), 'none'] }, { duration: 160, easing: 'ease-out' });
    };
    const start = () => { hovered = true; step = 0; bounce(); };
    const stop = () => { hovered = false; };
    link.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') start(); });
    link.addEventListener('pointerleave', stop);
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) start(); });
    link.addEventListener('blur', stop);
    addEventListener('pagehide', stop);
  });

  /* ---------- heading emojis: the hand waves, the phone rings ---------- */
  // Repeats while the heading is hovered; on leaving, goes straight back to rest
  const onHover = (el, frames, duration) => {
    const area = el.closest('h1');
    let loop;
    area.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') loop ??= el.animate(frames, { duration, iterations: Infinity });
    });
    area.addEventListener('pointerleave', () => {
      if (!loop) return;
      const now = getComputedStyle(el).transform;
      loop.cancel();
      loop = null;
      el.animate({ transform: [now, 'none'] }, { duration: 180, easing: 'ease-out' });
    });
  };
  const turn = (offset, deg, scale = 1) => ({ offset, transform: `rotate(${deg}deg) scale(${scale})`, easing: 'ease-in-out' });

  all('.wave', el => onHover(el, [turn(0, 0), turn(0.3, 20), turn(0.75, -14), turn(1, 0)], 620));

  // Rings in short bursts with a pause in between, like a real phone
  const shakes = [1, -1, 1, -1, 1, -1, 0.6, -0.4].map((side, i) => turn(0.06 + i * 0.07, 13 * side, 1.1));
  all('.ring', el => onHover(el, [turn(0, 0), ...shakes, turn(0.66, 0), turn(1, 0)], 1000));

  /* ---------- cursor follower (mouse only) ---------- */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const cursor = document.createElement('div');
    cursor.className = 'cursor';
    cursor.setAttribute('aria-hidden', 'true');
    cursor.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="#000" stroke-width="2.5"><path d="M4 16 15.5 4.5M5.5 4.5h10v10"/></svg>';
    const arrow = cursor.firstChild;
    document.body.append(cursor);

    // Projects get the large arrow circle, other links grow the dot a little (see .cursor in styles.css)
    const sizes = [['.next, .index ol a', 'project'], ['.btn, .nav a, .more a, .reach a, .social a', 'link']];
    const ease = 0.55 / (10 * Math.LN2); // follows like a 0.55s expo.out tween
    let x, y, tx, ty, last, frame = 0;

    const readTarget = () => {
      const el = document.elementFromPoint(tx, ty);
      const match = el && sizes.find(([selector]) => el.closest(selector));
      if (match) cursor.dataset.size = match[1]; else delete cursor.dataset.size;
    };
    const tick = now => {
      const k = 1 - Math.exp(-Math.min((now - last) / 1000, 0.05) / ease);
      last = now;
      x += (tx - x) * k;
      y += (ty - y) * k;
      const settled = Math.hypot(tx - x, ty - y) < 0.1;
      if (settled) { x = tx; y = ty; }
      // The large circle stretches along its path, more the faster it moves
      const dx = tx - x, dy = ty - y;
      const stretch = cursor.dataset.size === 'project' ? Math.min(Math.hypot(dx, dy) * 0.002, 0.3) : 0;
      const angle = stretch ? Math.atan2(dy, dx) : 0;
      cursor.style.transform = `translate(${x}px,${y}px) rotate(${angle}rad) scale(${1 + stretch},${1 - stretch})`;
      arrow.style.transform = `rotate(${-angle}rad)`;
      frame = settled ? 0 : requestAnimationFrame(tick);
    };
    const moveTo = (px, py) => {
      tx = px; ty = py;
      if (!cursor.classList.contains('on')) { x = tx; y = ty; cursor.classList.add('on'); }
      readTarget();
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    };

    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') moveTo(e.clientX, e.clientY); }, { passive: true });
    addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') cursor.classList.add('down'); });
    addEventListener('pointerup', () => cursor.classList.remove('down'));
    addEventListener('dragend', () => cursor.classList.remove('down'));
    root.addEventListener('mouseleave', () => cursor.classList.remove('on'));
    // The page can move under a still pointer
    addEventListener('scroll', () => { if (cursor.classList.contains('on')) readTarget(); }, { passive: true });

    // Keep its place from one page to the next
    addEventListener('pagehide', () => {
      if (cursor.classList.contains('on')) sessionStorage.setItem('cursor', JSON.stringify([tx, ty]));
      cursor.classList.remove('down');
    });
    const kept = sessionStorage.getItem('cursor');
    sessionStorage.removeItem('cursor');
    if (kept) moveTo(...JSON.parse(kept));
  }

  /* ---------- "Next project" transition ---------- */
  const next = document.querySelector('.next');
  if (!next) return;

  // Load the next page early so the move can start at once
  let nextPage;
  const load = () => nextPage ||= fetch(next.href).then(r => r.ok ? r.text() : Promise.reject());
  const quietLoad = () => load().catch(() => {});
  next.addEventListener('pointerenter', quietLoad);
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { quietLoad(); o.disconnect(); } }, { rootMargin: '100% 0px' }).observe(next);

  // Lay out the top of the next page invisibly to learn where things will land
  const measure = html => {
    const main = new DOMParser().parseFromString(html, 'text/html').querySelector('main');
    let el = main.querySelector('.gallery');
    while (el.nextElementSibling) el.nextElementSibling.remove();
    const box = document.importNode(main, true);
    box.style.cssText = `position:absolute;top:0;left:0;width:${root.clientWidth}px;visibility:hidden;pointer-events:none`;
    document.body.append(box);
    const origin = box.getBoundingClientRect();
    const rect = e => { const r = e.getBoundingClientRect(); return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }; };
    const h1 = box.querySelector('h1');
    const result = { title: rect(h1), titleSize: parseFloat(getComputedStyle(h1).fontSize), tiles: openingTiles(box).map(rect) };
    box.remove();
    return result;
  };

  let leaving = false, flying = [];
  const fly = (el, r, css) => {
    el.style.cssText = `position:fixed;z-index:4;margin:0;pointer-events:none;left:${r.left}px;top:${r.top}px;${css}`;
    document.body.append(el);
    flying.push(el);
  };

  next.addEventListener('click', async event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (leaving) return;
    leaving = true;
    try {
      const target = measure(await load());
      lenis?.stop();
      const move = { duration: 1100, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' };

      const name = next.querySelector('.next-title b'), from = name.getBoundingClientRect(), style = getComputedStyle(name);
      const title = document.createElement('div');
      title.textContent = name.textContent;
      title.setAttribute('aria-hidden', 'true');
      fly(title, from, `font-size:${style.fontSize};line-height:${from.height}px;font-weight:700;white-space:nowrap;transform-origin:0 50%`);
      const dy = target.title.y + target.title.h / 2 - (from.top + from.height / 2);
      const moves = [title.animate({ transform: ['none', `translate(${target.title.x - from.left}px,${dy}px) scale(${target.titleSize / parseFloat(style.fontSize)})`] }, move)];

      next.querySelectorAll('.next-peek img').forEach((img, i) => {
        const r = img.getBoundingClientRect(), t = target.tiles[i], copy = img.cloneNode(), tone = getComputedStyle(img).filter;
        copy.loading = 'eager';
        fly(copy, r, `width:${r.width}px;height:${r.height}px;border-radius:.5rem;transform-origin:0 0`);
        moves.push(copy.animate({ transform: ['none', `translate(${t.x - r.left}px,${t.y - r.top}px) scale(${t.w / r.width})`] }, move));
        // Colour comes in on the way (on phones there is no hover to do it first)
        copy.animate({ filter: [tone, 'grayscale(0)'] }, { duration: 600, easing: 'ease', fill: 'forwards' });
      });

      next.style.visibility = 'hidden';
      document.querySelector('main').animate({ opacity: [1, 0], transform: ['none', 'translateY(-6rem)'] }, { duration: 700, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
      await Promise.all(moves.map(a => a.finished));
      sessionStorage.setItem('next', new URL(next.href).pathname);
    } catch { /* no animation possible: just open the page */ }
    location.href = next.href;
  });

  // Coming back with the browser's Back button: restore the page
  addEventListener('pageshow', e => {
    if (!e.persisted) return;
    flying.forEach(el => el.remove());
    flying = [];
    leaving = false;
    next.style.visibility = '';
    document.querySelector('main').getAnimations().forEach(a => a.cancel());
    lenis?.start();
  });
})();
