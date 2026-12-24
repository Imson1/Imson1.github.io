// Builds the Playground page from playground-list.js. Runs before js/motion.js, which adds the reveals.
(() => {
  const wall = document.querySelector('.works');
  const tile = ({ file, title = '', alt = title }) => {
    const figure = document.createElement('figure');
    const video = /\.(mp4|webm)$/i.test(file);
    const media = document.createElement(video ? 'video' : 'img');
    if (video) {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      Object.assign(media, { muted: true, loop: true, playsInline: true, autoplay: !still, controls: still, preload: 'metadata' });
      if (alt) media.setAttribute('aria-label', alt);
    } else {
      Object.assign(media, { alt, loading: 'lazy', decoding: 'async' });
    }
    // Square until the file is loaded, then its own shape
    media.addEventListener(video ? 'loadedmetadata' : 'load', () => media.classList.add('loaded'), { once: true });
    media.src = 'images/playground/' + encodeURIComponent(file);
    figure.append(media);
    if (title) {
      const caption = document.createElement('figcaption');
      caption.className = 'soft';
      caption.textContent = title;
      figure.append(caption);
    }
    return figure;
  };
  // Shown only while the list is empty
  const blank = () => {
    const figure = document.createElement('figure');
    figure.innerHTML = '<div class="blank soft">Your work here</div>';
    return figure;
  };
  const tiles = playground.length ? playground.map(tile) : Array.from({ length: 6 }, blank);

  // Deal the works into columns from left to right, so the order in the list is the order on screen
  const phone = matchMedia('(max-width: 43.75em)'), tablet = matchMedia('(max-width: 74.99em)');
  const lay = () => {
    const columns = Array.from({ length: phone.matches ? 1 : tablet.matches ? 2 : 3 }, () => document.createElement('div'));
    tiles.forEach((t, i) => columns[i % columns.length].append(t));
    wall.replaceChildren(...columns);
    wall.querySelectorAll('video[autoplay]').forEach(v => v.play().catch(() => {}));
  };
  lay();
  phone.addEventListener('change', lay);
  tablet.addEventListener('change', lay);
})();
