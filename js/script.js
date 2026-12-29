(() => {
  const WEDDING = new Date('2027-02-07T08:00:00+05:30');   // countdown ends here (8 AM, India time)
  const NAMES_AT = 5.95;  // second of the film at which the names appear (on a beat of the song)
  // The file already begins at the right moment (1:28 of song.mp3: a short solo voice, then the drums enter
  // as the doors stand open), so phones never have to jump inside it
  const SONG = 'assets/song.m4a';

  const body = document.body;
  const film = document.getElementById('film');
  const still = document.getElementById('still');
  const wide = matchMedia('(min-aspect-ratio: 62/100)');  // laptop, tablet, phone held sideways
  const label = document.querySelector('.seal em');
  let size;

  /* ---------- Music: starts with the film and plays through every page ---------- */
  const music = (() => {
    const LOUD = .95, SOFT = .55;           // film and last page / reading pages
    const el = new Audio(), button = document.getElementById('music');
    el.loop = true; el.preload = 'auto';
    let on = false, begun = 0, target = LOUD, vol = 0, last = 0, ramping = false;
    let ready = false;                      // the player has the song
    const stop = new AbortController();
    let ctx, gain, buffer, node;            // second player, used where <audio> is blocked

    // Normally the whole song is in memory before the tap, so a weak signal cannot stop it.
    // Tapped before that: play it while it downloads
    const saved = getSong(stop.signal).then(b => use(URL.createObjectURL(new Blob([b], { type: 'audio/mp4' })))).catch(() => use(SONG));
    function use(url) { if (!ready) { ready = true; el.src = url; } }
    const elapsed = () => (performance.now() - begun) / 1000;
    el.addEventListener('error', useSecond, { once: true });

    async function useSecond() {
      if (ctx) return;
      try {
        ctx = new AudioContext(); gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
        buffer = await ctx.decodeAudioData(await getSong());
        if (begun) startSecond();
      } catch { ctx = null; }
    }
    function startSecond() {
      if (node || !buffer) return;
      node = ctx.createBufferSource(); node.buffer = buffer; node.loop = true; node.connect(gain);
      node.start(0, elapsed() % buffer.duration);
    }

    // Every second: if the phone stopped the song (a call, a notification, another app), carry on from the same place
    let seen = -1, still = 0;
    function revive() {
      if (!on || !begun || document.hidden) { still = 0; return; }
      if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); return; }
      if (el.paused) { el.play().catch(() => {}); return; }
      still = el.currentTime === seen && el.readyState > 2 ? still + 1 : 0; seen = el.currentTime;
      if (still >= 2) { still = 0; el.pause(); el.currentTime = seen; el.play().catch(() => {}); }
    }
    setInterval(revive, 1000);
    addEventListener('touchend', revive, { passive: true });   // some phones only allow it from a touch
    function fade(now) {
      if (!ramping) return;
      const step = Math.max(0, Math.min(.1, (now - last) / 1000)); last = now;   // a frame may be stamped slightly early
      const goal = on ? target : 0;
      vol += Math.sign(goal - vol) * Math.min(Math.abs(goal - vol), step * (vol < .3 && goal ? 3 : .5));
      vol = Math.max(0, Math.min(1, vol));
      if (gain) gain.gain.value = vol; else el.volume = vol;
      if (vol === goal) ramping = false; else requestAnimationFrame(fade);
    }
    function ramp() { if (!ramping) { ramping = true; last = performance.now(); requestAnimationFrame(fade); } }
    function show() { button.classList.toggle('off', !on); button.setAttribute('aria-label', on ? 'Turn music off' : 'Turn music on'); }
    async function play() {
      on = true; show();
      if (ctx) { ctx.resume(); startSecond(); }
      else try { await el.play(); } catch (e) { if (!ctx && e.name === 'NotAllowedError') { on = false; show(); } }
      ramp();
    }
    function pause() { on = false; show(); if (ctx) ctx.suspend(); else el.pause(); }

    button.addEventListener('click', () => on ? pause() : play());
    let resume = false;                     // quiet while the guest is in the maps app or another tab
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if ((resume = on)) pause(); } else if (resume) { resume = false; play(); }
    });
    return {
      saved,
      unlock() {                            // inside the tap: phones allow sound only from here
        if (ctx) return void ctx.resume();
        if (!ready) { use(SONG); stop.abort(); }
        el.volume = 0; el.play().catch(() => {}); el.pause();
      },
      begin() {
        if (begun) return;
        begun = performance.now();
        play();
      },
      loud(yes) { target = yes ? LOUD : SOFT; ramp(); }
    };
  })();
  async function getSong(signal) {
    const reply = await fetch(SONG, { priority: 'high', signal });
    if (!reply.ok) throw new Error(SONG);
    return reply.arrayBuffer();
  }

  // Pick the laptop or the phone film
  function choose() {
    const next = wide.matches ? 'desktop' : 'mobile';
    if (next === size) return;
    size = next;
    const ended = body.classList.contains('done');
    still.src = `assets/${ended ? 'end' : 'start'}-${size}.jpg?v=6`;
    still.classList.remove('off');
    film.removeAttribute('src');
    // Sharp (high-resolution) screens get the 2560x1440 film
    const sharp = next === 'desktop' && innerHeight * devicePixelRatio > 1100;
    loadFilm(next, `assets/intro-${next}${sharp ? '-hd' : ''}.mp4?v=6`);
  }

  // Download the whole film before the tap, so it plays without stopping.
  // Order: song (small), film, then the pictures further down the page
  let file, filmStop;
  async function loadFilm(name, path) {
    file = path;
    filmStop?.abort();
    const { signal } = filmStop = new AbortController();
    try {
      await music.saved;
      const reply = await fetch(path, { signal });
      if (!reply.ok) throw 0;
      const url = URL.createObjectURL(await reply.blob());
      if (size === name && !film.getAttribute('src')) film.src = url;
    } catch {
      if (!signal.aborted && size === name && !film.getAttribute('src')) film.src = file;
    }
    if (!signal.aborted) loadPictures();
  }
  function loadPictures() { document.querySelectorAll('img[loading]').forEach(i => i.loading = 'eager'); }

  function showNames() { body.classList.add('named'); }

  function finish() {
    loadPictures();
    showNames();
    music.loud(false);
    body.classList.add('done');
    if (document.getElementById('content').children.length) body.classList.remove('closed');
    document.dispatchEvent(new Event('invitation-open'));   // for your own code
  }

  // Film cannot play at all: go straight to the names
  function skip() {
    body.classList.add('open');
    music.begin();
    still.src = `assets/end-${size}.jpg?v=6`;
    still.classList.remove('off');
    finish();
  }

  // Tap: the circle says OPENING until the film really starts
  let tapped = false;
  async function open() {
    if (tapped) return;
    tapped = true;
    music.unlock();
    film.muted = true;              // the film is silent, the song plays beside it
    label.textContent = 'OPENING…';
    if (!film.getAttribute('src')) { filmStop.abort(); film.src = file; }   // tapped early: stream it
    try { await film.play(); } catch { skip(); }
  }

  // Always begin at the closed temple
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);

  choose();
  // Phone turned: change film, except in the middle of playing
  wide.addEventListener('change', () => {
    if (!tapped || body.classList.contains('done')) choose();
  });
  document.getElementById('open').addEventListener('click', open);
  film.addEventListener('playing', () => { body.classList.add('open'); still.classList.add('off'); music.begin(); watch(); });
  function watch() { if (film.currentTime >= NAMES_AT) showNames(); else requestAnimationFrame(watch); }
  film.addEventListener('ended', () => { finish(); choose(); });

  /* ---------- Meet the couple: everything appears while scrolling ---------- */
  const couple = document.getElementById('couple');
  const add = (el, cls, delay = 0) => { el.classList.add(...cls.split(' ')); el.style.setProperty('--d', delay + 's'); };

  const head = couple.querySelector('header');
  add(head.querySelector('.tag'), 'r', .1);
  add(head.querySelector('h2'), 'write', .35);
  couple.querySelectorAll('.card').forEach(card => {
    add(card, card.classList.contains('groom') ? 'r from-left' : 'r from-right');
    [...card.children].slice(1).forEach((el, i) => add(el, el.matches('h3') ? 'write' : 'r', .25 + i * .2));
  });
  const bless = couple.querySelector('.bless'), quote = bless.querySelector('.quote');
  const words = quote.textContent.trim().split(/\s+/);
  quote.replaceChildren(...words.flatMap((w, i) => {
    const b = document.createElement('span'); b.textContent = w; add(b, 'word', i * .11); return [b, ' '];
  }));
  add(bless.querySelector('.tag'), 'r', words.length * .11 + .2);
  add(couple.querySelector('.temple'), 'r', .1);

  const seen = new IntersectionObserver(list => list.forEach(x => {
    if (x.isIntersecting) { x.target.classList.add('in'); seen.unobserve(x.target); }
  }), { threshold: .2, rootMargin: '0px 0px -8% 0px' });
  [head, ...couple.querySelectorAll('.card'), bless, couple.querySelector('.scene')].forEach(x => seen.observe(x));

  // Small golden lights drifting up
  function sparks(section, many) {
    for (let i = 0; i < many; i++) {
      const s = document.createElement('i'), t = 9 + (i * 37 % 8);
      s.className = 'spark';
      s.style.cssText = `left:${(i * 61 + 7) % 100}%;bottom:${(i * 43) % 70}%;--dx:${(i * 29 % 90) - 45}px;animation-duration:${t}s;animation-delay:-${i * 1.7}s`;
      section.append(s);
    }
  }
  sparks(couple, 14);

  // Lamps: a light breeze, a push from scrolling, a bigger push when touched
  function swingLamps(section) {
    new IntersectionObserver(([x], o) => { if (x.isIntersecting) { section.classList.add('lit'); o.disconnect(); } }, { rootMargin: '0px 0px -90px 0px' }).observe(section);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lamps = [...section.querySelectorAll('.lamp')].map((el, i) => ({ el, box: el.firstElementChild, a: 0, v: 0, way: i ? -1 : 1, i }));
    lamps.forEach(l => l.el.addEventListener('pointerdown', () => { l.v += 34 * l.way; }));
    let on = false, last = 0, y = 0;
    const move = now => {
      if (!on) return;
      const dt = Math.min(.04, (now - last) / 1000); last = now;
      const push = Math.max(-60, Math.min(60, scrollY - y)); y = scrollY;
      for (const l of lamps) {
        const breeze = 13 * Math.sin(now / 1150 + l.i * 1.9) + 7 * Math.sin(now / 530 + l.i * 4);
        l.v += (breeze - 9 * l.a - .8 * l.v) * dt + push * .16 * l.way;
        l.v = Math.max(-45, Math.min(45, l.v));
        l.a = Math.max(-13, Math.min(13, l.a + l.v * dt));
        l.box.style.transform = `rotate(${l.a.toFixed(3)}deg)`;
        l.box.style.setProperty('--lean', (-l.a - l.v * .55).toFixed(2) + 'deg');   // flames stay upright and trail behind
      }
      requestAnimationFrame(move);
    };
    new IntersectionObserver(([x]) => {
      if (x.isIntersecting && !on) { on = true; last = performance.now(); y = scrollY; requestAnimationFrame(move); }
      on = x.isIntersecting;
    }).observe(section);
  }
  swingLamps(couple);

  /* ---------- Countdown: the date card opens when the guest reaches it ---------- */
  const $ = id => document.getElementById(id);
  const count = $('countdown'), box = $('datebox');
  add(count.querySelector('.tag'), 'r', .1);
  add(count.querySelector('h2'), 'write', .3);
  add(box, 'r', .3);
  seen.observe(count.querySelector('header')); seen.observe(box);

  function goldDust() {
    if (!box.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const b = box.getBoundingClientRect(), base = count.getBoundingClientRect();
    for (let i = 0; i < 30; i++) {
      const d = document.createElement('i'), a = Math.random() * 6.283, far = 90 + Math.random() * 170, big = .4 + Math.random() * .8;
      d.className = 'dust'; d.style.left = b.left - base.left + b.width / 2 + 'px'; d.style.top = b.top - base.top + b.height / 2 + 'px';
      count.append(d);
      d.animate([{ transform: `scale(${big})`, opacity: 1 }, { transform: `translate(${Math.cos(a) * far}px,${Math.sin(a) * far}px) scale(${big})`, opacity: 1, offset: .55 }, { transform: `translate(${Math.cos(a) * far * 1.2}px,${Math.sin(a) * far + 90}px) scale(.2)`, opacity: 0 }],
        { duration: 1500 + Math.random() * 800, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => d.remove();
    }
  }

  new IntersectionObserver(([x], o) => { if (x.isIntersecting) { goldDust(); o.disconnect(); } }, { threshold: .5 }).observe(box);

  // The clock
  const put = (id, n) => { const b = $(id); if (b.textContent !== String(n)) { b.textContent = n; b.classList.remove('tick'); void b.offsetWidth; b.classList.add('tick'); } };
  function clock() {
    const s = Math.floor((WEDDING - Date.now()) / 1000);
    if (s <= 0) {
      $('clock').hidden = true; $('today').hidden = false;
      if (s < -86400) $('today').textContent = 'Thank you for celebrating with us';
      return;
    }
    put('cd', Math.floor(s / 86400)); put('ch', Math.floor(s / 3600) % 24); put('cm', Math.floor(s / 60) % 60); put('cs', s % 60);
    setTimeout(clock, 1000 - Date.now() % 1000);
  }
  clock();

  /* ---------- Events ---------- */
  const events = $('events');
  sparks(events, 14);
  add(events.querySelector('.tag'), 'r', .1);
  add(events.querySelector('h2'), 'write', .3);
  seen.observe(events.querySelector('header'));
  events.querySelectorAll('.event').forEach((card, i) => {
    add(card, 'r', innerWidth >= 900 ? i * .22 : 0);
    [...card.children].slice(1).forEach((el, k) => add(el, 'r', .45 + k * .2 + (innerWidth >= 900 ? i * .22 : 0)));
    seen.observe(card);
  });

  /* ---------- Thank you ---------- */
  const thanks = $('thanks'), bye = thanks.querySelector('.bye');
  [...bye.children].forEach((el, i) => add(el, el.matches('h2, .us') ? 'write' : 'r', .15 + i * .3));
  seen.observe(bye);
  new IntersectionObserver(([x]) => { if (body.classList.contains('done')) music.loud(x.isIntersecting); }, { threshold: .5 }).observe(thanks);
})();
