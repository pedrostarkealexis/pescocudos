(() => {
  'use strict';

  const CUE_VIDEO_URL = './cue.mp4';
  const POOL_SIZE = 9;
  const CENTER_SLOT = 4;

  // Itens genéricos leves (10 > POOL_SIZE para nunca repetir item visível no pool)
  const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const metricRanges = [
    { likes: [12000, 85000], comments: [250, 2400] },
    { likes: [80000, 450000], comments: [1800, 12000] },
    { likes: [500000, 3500000], comments: [10000, 90000] },
  ];
  const ITEMS = [
    { author: '@nome_usuario', initials: '@', color: '#e11d48', bg: 'linear-gradient(160deg,#2b1025,#5b1d3d,#1a0c18)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 0, saves: 21, shares: 40, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#2563eb', bg: 'linear-gradient(160deg,#081529,#12355b,#07101c)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 1, saves: 89, shares: 112, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#059669', bg: 'linear-gradient(160deg,#062119,#0d4a36,#051410)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 2, saves: 412, shares: 305, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#d97706', bg: 'linear-gradient(160deg,#291507,#5c2d0c,#180c04)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 0, saves: 15, shares: 7, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#7c3aed', bg: 'linear-gradient(160deg,#1a0b2e,#3b1869,#10061c)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 1, saves: 260, shares: 91, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#0284c7', bg: 'linear-gradient(160deg,#061c2c,#0c3f5e,#04111a)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 0, saves: 44, shares: 22, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#db2777', bg: 'linear-gradient(160deg,#29091a,#61133a,#14050d)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 2, saves: 1100, shares: 640, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#475569', bg: 'linear-gradient(160deg,#111318,#272c36,#0a0b0e)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 0, saves: 32, shares: 14, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#0d9488', bg: 'linear-gradient(160deg,#05211e,#0c4a43,#041312)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 1, saves: 130, shares: 45, liked: false },
    { author: '@nome_usuario', initials: '@', color: '#ea580c', bg: 'linear-gradient(160deg,#291006,#63240b,#170903)', caption: 'descricao vai ser escrita aqui', music: 'nome do audio - @nome_usuario', tier: 2, saves: 310, shares: 128, liked: false },
  ];

  ITEMS.forEach((item) => {
    const ranges = metricRanges[item.tier];
    item.likes = randomInt(...ranges.likes);
    item.comments = randomInt(...ranges.comments);
  });

  const feed = document.getElementById('feed');
  const fsBtn = document.getElementById('fullscreen-btn');
  const cueOverlay = document.getElementById('cue-overlay');
  const cueVideo = document.getElementById('cue-video');
  const cueFallback = document.getElementById('cue-fallback');

  let baseIndex = -CENTER_SLOT;
  let isTouching = false;
  let settleTimer = null;
  let slideHeight = 0;

  let cueActive = false;
  let savedScroll = 0;
  let videoBroken = false;
  let videoPrimed = false;
  let fallbackTimer = null;
  let syncSocket = null;
  let syncReconnectTimer = null;
  let syncHeartbeatTimer = null;
  let lastPongAt = 0;

  const mod = (n, m) => ((n % m) + m) % m;
  const getItem = (idx) => ITEMS[mod(idx, ITEMS.length)];
  const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(n));

  function buildSlide() {
    const el = document.createElement('article');
    el.className = 'slide';
    el.innerHTML = `
      <div class="actions">
        <div class="avatar-box">
          <div class="avatar"></div>
          <span class="plus-badge">
            <svg viewBox="0 0 24 24" width="12" height="12">
              <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
            </svg>
          </span>
        </div>

        <button class="action-btn like-btn" type="button" aria-label="Curtir">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M12 5.6C10.6 3.7 8.4 3.2 6.8 3.4C4.1 3.7 2.2 6.1 2.4 9.1C2.6 13.1 7.2 16.9 11.3 20.1C11.7 20.4 12.3 20.4 12.7 20.1C16.8 16.9 21.4 13.1 21.6 9.1C21.8 6.1 19.9 3.7 17.2 3.4C15.6 3.2 13.4 3.7 12 5.6Z" />
          </svg>
          <span class="like-count"></span>
        </button>

        <button class="action-btn" type="button" aria-label="Comentários">
          <svg viewBox="0 0 24 24">
            <path fill-rule="evenodd" fill="currentColor" d="M12 3.2C6.5 3.2 2.2 6.9 2.2 11.4C2.2 13.8 3.4 15.9 5.3 17.4C5.2 18.6 4.7 19.8 3.9 20.7C3.7 20.9 3.9 21.2 4.2 21.2C5.9 21 7.6 20.4 8.9 19.6C9.9 19.8 10.9 19.9 12 19.9C17.5 19.9 21.8 16.1 21.8 11.4C21.8 6.9 17.5 3.2 12 3.2Z M6.75 11.4a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0-2.5 0 M10.75 11.4a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0-2.5 0 M14.75 11.4a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0-2.5 0" />
          </svg>
          <span class="comment-count"></span>
        </button>

        <button class="action-btn" type="button" aria-label="Salvar">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5v16.1a.6.6 0 0 1-.95.48L12 16.6l-6.05 4.48A.6.6 0 0 1 5 20.6V4.5A1.5 1.5 0 0 1 6.5 3z" />
          </svg>
          <span class="save-count"></span>
        </button>

        <button class="action-btn" type="button" aria-label="Compartilhar">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M14.2 4.4c0-.65.77-.98 1.24-.54l6.8 6.45c.35.33.35.89 0 1.22l-6.8 6.45c-.47.44-1.24.11-1.24-.54v-3.2c-4.7 0-8.15 1.4-10.75 4.9-.32.43-.99.16-.92-.37.86-6.24 4.52-10.35 11.67-11.02V4.4z" />
          </svg>
          <span class="share-count"></span>
        </button>

        <div class="disc">
          <div class="disc-inner"></div>
        </div>
      </div>

      <div class="info">
        <div class="author"></div>
        <p class="caption"></p>
        <div class="music">
          <svg viewBox="0 0 24 24">
            <path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="6" cy="18" r="3" fill="currentColor" />
            <circle cx="18" cy="16" r="3" fill="currentColor" />
          </svg>
          <span class="music-text"></span>
        </div>
      </div>
    `;

    el.querySelector('.like-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (cueActive) return;
      const item = getItem(Number(el.dataset.idx));
      item.liked = !item.liked;
      item.likes += item.liked ? 1 : -1;
      el.querySelector('.like-btn').classList.toggle('liked', item.liked);
      el.querySelector('.like-count').textContent = fmt(item.likes);
    });

    return el;
  }

  function hydrate(el, idx) {
    const item = getItem(idx);
    el.dataset.idx = String(idx);
    el.style.background = item.bg;

    const av = el.querySelector('.avatar');
    av.textContent = item.initials;
    av.style.background = item.color;
    el.querySelector('.disc-inner').style.background = item.color;

    el.querySelector('.author').textContent = item.author;
    el.querySelector('.caption').textContent = item.caption;
    el.querySelector('.music-text').textContent = item.music;

    el.querySelector('.like-btn').classList.toggle('liked', item.liked);
    el.querySelector('.like-count').textContent = fmt(item.likes);
    el.querySelector('.comment-count').textContent = fmt(item.comments);
    el.querySelector('.save-count').textContent = fmt(item.saves);
    el.querySelector('.share-count').textContent = fmt(item.shares);
  }

  function markActiveSlide() {
    const h = feed.clientHeight;
    if (!h) return;
    const active = Math.max(0, Math.min(POOL_SIZE - 1, Math.round(feed.scrollTop / h)));
    for (let i = 0; i < feed.children.length; i++) {
      feed.children[i].classList.toggle('active', i === active);
    }
  }

  function recenterFeed() {
    if (cueActive || isTouching) return;
    const h = feed.clientHeight;
    if (!h) return;

    const slot = Math.max(0, Math.min(POOL_SIZE - 1, Math.round(feed.scrollTop / h)));
    const delta = slot - CENTER_SLOT;
    if (delta === 0) return;

    if (Math.abs(delta) >= POOL_SIZE) {
      baseIndex += delta;
      for (let i = 0; i < POOL_SIZE; i++) hydrate(feed.children[i], baseIndex + i);
      feed.scrollTop = CENTER_SLOT * h;
      markActiveSlide();
      return;
    }

    const activeEl = feed.children[slot];
    const diff = feed.scrollTop - activeEl.offsetTop;

    if (delta > 0) {
      baseIndex += delta;
      for (let i = 0; i < delta; i++) {
        const first = feed.firstElementChild;
        feed.appendChild(first);
        hydrate(first, baseIndex + POOL_SIZE - delta + i);
      }
    } else {
      const abs = Math.abs(delta);
      baseIndex += delta;
      for (let i = 0; i < abs; i++) feed.prepend(feed.lastElementChild);
      for (let i = 0; i < abs; i++) hydrate(feed.children[i], baseIndex + i);
    }

    feed.scrollTop = activeEl.offsetTop + diff;
    markActiveSlide();
  }

  function initFeed() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < POOL_SIZE; i++) {
      const slide = buildSlide();
      hydrate(slide, baseIndex + i);
      frag.appendChild(slide);
    }
    feed.appendChild(frag);

    requestAnimationFrame(() => {
      slideHeight = feed.clientHeight;
      feed.scrollTop = CENTER_SLOT * slideHeight;
      markActiveSlide();
    });

    new ResizeObserver(() => {
      const h = feed.clientHeight;
      if (!h || h === slideHeight) return;
      const prev = slideHeight || h;
      const slot = Math.max(0, Math.min(POOL_SIZE - 1, Math.round(feed.scrollTop / prev)));
      slideHeight = h;
      if (!cueActive) feed.scrollTop = slot * h;
      else savedScroll = slot * h;
    }).observe(feed);
  }

  feed.addEventListener('touchstart', () => {
    isTouching = true;
    clearTimeout(settleTimer);
  }, { passive: true });

  const onRelease = () => {
    isTouching = false;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(recenterFeed, 120);
  };
  feed.addEventListener('touchend', onRelease, { passive: true });
  feed.addEventListener('touchcancel', onRelease, { passive: true });

  feed.addEventListener('scroll', () => {
    if (cueActive) return;
    markActiveSlide();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(recenterFeed, 120);
  }, { passive: true });

  if ('onscrollend' in window) {
    feed.addEventListener('scrollend', () => {
      clearTimeout(settleTimer);
      recenterFeed();
    }, { passive: true });
  }

  // Tela cheia + WakeLock + pré-desbloqueio silencioso do vídeo no primeiro clique/toque
  function enterStageMode() {
    fsBtn.classList.add('hidden');
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    navigator.wakeLock?.request('screen').catch(() => {});

    if (!videoPrimed && !videoBroken && !cueActive) {
      videoPrimed = true;
      cueVideo.play().then(() => {
        if (!cueActive) {
          cueVideo.pause();
          cueVideo.currentTime = 0;
        }
      }).catch(() => { videoPrimed = false; });
    }
  }

  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
    fsBtn.classList.add('hidden');
  }
  fsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    enterStageMode();
  });
  document.addEventListener('click', enterStageMode, { once: true });

  // Pré-carregamento do .mp4 em segundo plano
  cueVideo.muted = true;
  cueVideo.defaultMuted = true;
  cueVideo.playsInline = true;
  cueVideo.src = CUE_VIDEO_URL;
  cueVideo.load();

  cueVideo.addEventListener('error', () => {
    videoBroken = true;
    if (cueActive) runFallback();
  });
  cueVideo.addEventListener('ended', stopCue);

  // Bloqueia rolagem acidental durante o takeover no iOS/Android
  cueOverlay.addEventListener('touchmove', (e) => { if (cueActive) e.preventDefault(); }, { passive: false });
  cueOverlay.addEventListener('wheel', (e) => { if (cueActive) e.preventDefault(); }, { passive: false });

  function runFallback() {
    clearTimeout(fallbackTimer);
    cueVideo.style.display = 'none';
    cueFallback.hidden = false;
    fallbackTimer = setTimeout(stopCue, 4000);
  }

  // Função isolada pronta para conectar ao WebSocket
  function triggerCue() {
    if (cueActive) return;
    cueActive = true;
    fsBtn.classList.add('hidden');

    const h = feed.clientHeight || 1;
    savedScroll = Math.round(feed.scrollTop / h) * h;
    feed.scrollTop = savedScroll;
    feed.classList.add('locked');

    cueOverlay.classList.add('active');
    cueOverlay.setAttribute('aria-hidden', 'false');

    if (videoBroken) {
      runFallback();
      return;
    }

    cueFallback.hidden = true;
    cueVideo.style.display = 'block';
    cueVideo.muted = true;
    try { cueVideo.currentTime = 0; } catch {}
    cueVideo.play().catch(runFallback);
  }

  function stopCue() {
    if (!cueActive) return;
    clearTimeout(fallbackTimer);
    cueActive = false;

    cueOverlay.classList.remove('active');
    cueOverlay.setAttribute('aria-hidden', 'true');
    cueFallback.hidden = true;
    cueVideo.pause();
    try { cueVideo.currentTime = 0; } catch {}

    feed.classList.remove('locked');
    feed.scrollTop = savedScroll;
    markActiveSlide();
    recenterFeed();
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cueActive) {
      stopCue();
    } else if (!cueActive && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      feed.scrollBy({ top: (e.key === 'ArrowDown' ? 1 : -1) * feed.clientHeight, behavior: 'smooth' });
    }
  });

  // API pronta para comandos locais e recebidos pelo WebSocket.
  window.StageSync = { trigger: triggerCue, stop: stopCue };

  function connectStageSync(force = false) {
    clearTimeout(syncReconnectTimer);
    if (document.hidden || !navigator.onLine) {
      syncReconnectTimer = setTimeout(connectStageSync, 1500);
      return;
    }
    if (syncSocket && !force && (syncSocket.readyState === WebSocket.OPEN || syncSocket.readyState === WebSocket.CONNECTING)) return;
    if (syncSocket && force) syncSocket.close();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
    syncSocket = socket;
    lastPongAt = Date.now();

    socket.addEventListener('open', () => {
      lastPongAt = Date.now();
      clearInterval(syncHeartbeatTimer);
      syncHeartbeatTimer = setInterval(() => {
        if (syncSocket !== socket || socket.readyState !== WebSocket.OPEN) return;
        if (Date.now() - lastPongAt > 65000) {
          socket.close();
          return;
        }
        socket.send('ping');
      }, 30000);
    });

    socket.addEventListener('message', (event) => {
      if (event.data === 'pong') {
        lastPongAt = Date.now();
        return;
      }
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.type === 'trigger') triggerCue();
      if (message.type === 'stop') stopCue();
    });

    socket.addEventListener('close', () => {
      if (syncSocket !== socket) return;
      syncSocket = null;
      clearInterval(syncHeartbeatTimer);
      if (document.hidden || !navigator.onLine) return;
      syncReconnectTimer = setTimeout(connectStageSync, 1500);
    });
    socket.addEventListener('error', () => socket.close());
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) connectStageSync(true);
  });
  window.addEventListener('online', () => connectStageSync(true));

  connectStageSync();
  initFeed();
})();
