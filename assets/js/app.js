/**
 * ตัวควบคุมหลักของเว็บแอพจับไพ่ 108 ใบ
 * - กองไพ่เดียว จับใบบนสุดเสมอ (Single Stack Top-Card Draw) เป็นมาตรฐานทั้งแอพ
 * - สุ่มเฉพาะใบที่มีภาพอัปโหลดแล้วโดยอัตโนมัติ
 * - ย้ายตัวเลือกเสริม (ไพ่กลับหัว, เลขลำดับ, อัปเดตล้างแคช) ไปไว้ในเมนูตั้งค่า
 */
(function () {
  const config = window.DECK_CONFIG;
  const { createShuffledDeck, reshuffleRemaining } = window.DeckShuffle;
  const {
    loadCardIndex,
    getAvailableCardIds,
    getBackImage,
    preloadBackImages,
    renderCardBack,
    renderCardFront,
    preloadCardFront,
  } = window.CardRenderer;
  const { initProtection } = window.CardProtection;

  const MODES = [
    { id: '1', label: '1 ใบ', count: 1 },
    { id: '3', label: '3 ใบ', count: 3 },
    { id: '5', label: '5 ใบ', count: 5 },
    { id: '7', label: '7 ใบ', count: 7 },
    { id: '10', label: '10 ใบ', count: 10 },
    { id: '12', label: '12 ใบ', count: 12 },
    { id: 'free', label: 'จับไปเรื่อย', count: null },
  ];

  const state = {
    view: 'setup', // 'setup' | 'stack' | 'table'
    modeId: '3',
    availableCardIds: [],
    allowReversed: Boolean(config.DEFAULT_ALLOW_REVERSED),
    showOrderBadge: Boolean(config.DEFAULT_SHOW_ORDER_BADGE),
    theme: 'dark', // 'dark' | 'light'
    deck: [],
    drawn: [],
    lightboxIndex: -1,
    lightboxZoomed: false,
  };

  const els = {};

  function getSelectedMode() {
    return MODES.find((m) => m.id === state.modeId) || MODES[1];
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      els.toast.classList.remove('show');
    }, 2000);
  }

  function rerenderVisibleCardBacks() {
    if (els.setupBackCanvas) {
      renderCardBack(els.setupBackCanvas, config, 360, 540, state.theme);
    }
    if (els.stackBackCanvas) {
      renderCardBack(els.stackBackCanvas, config, 360, 540, state.theme);
    }
    if (els.tableGrid) {
      els.tableGrid.querySelectorAll('.card-back .card-canvas').forEach((canvas) => {
        renderCardBack(canvas, config, 320, 480, state.theme);
      });
    }
  }

  function setTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    els.themeBtn.textContent = theme === 'dark' ? 'โหมดสว่าง' : 'โหมดมืด';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#081326' : '#f6f0e3');
    }
    rerenderVisibleCardBacks();
    try {
      localStorage.setItem('tarot108_theme', theme);
    } catch (_) {}
  }

  function renderModeSelector() {
    els.modeGrid.innerHTML = '';
    MODES.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mode-btn${m.id === state.modeId ? ' active' : ''}${
        m.id === 'free' ? ' mode-free' : ''
      }`;
      btn.textContent = m.label;
      btn.addEventListener('click', () => {
        state.modeId = m.id;
        renderModeSelector();
        updateStartButtonLabel();
      });
      els.modeGrid.appendChild(btn);
    });
  }

  function updateStartButtonLabel() {
    const mode = getSelectedMode();
    if (mode.count === null) {
      els.startBtn.textContent = 'เริ่มจั่วใบบนสุด (จับไปเรื่อย)';
    } else {
      els.startBtn.textContent = `เริ่มจั่วใบบนสุด (${mode.count} ใบ)`;
    }
  }

  function switchView(nextView) {
    state.view = nextView;
    els.setupView.hidden = nextView !== 'setup';
    els.stackView.hidden = nextView !== 'stack';
    els.tableView.hidden = nextView !== 'table';
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /**
   * ค่ามาตรฐาน: สุ่มเฉพาะใบที่มีภาพอัปโหลดแล้วโดยอัตโนมัติ
   * (หากยังตรวจไม่พบภาพเลยจะใช้สำรับ 1..TOTAL_CARDS เป็นตัวสำรอง)
   */
  function getEffectiveConfig() {
    if (state.availableCardIds.length > 0) {
      return {
        ...config,
        READY_ONLY_MODE: true,
        READY_LIST: state.availableCardIds,
      };
    }
    return {
      ...config,
      READY_ONLY_MODE: false,
    };
  }

  function triggerShuffleDeck(withFeedback) {
    state.deck = createShuffledDeck(getEffectiveConfig(), state.allowReversed);
    state.drawn = [];

    if (withFeedback) {
      els.setupDeckVisual.classList.remove('shuffling');
      void els.setupDeckVisual.offsetWidth;
      els.setupDeckVisual.classList.add('shuffling');
      showToast(`สับสำรับแล้ว (${state.deck.length} ใบ)`);
    }
  }

  function startSession() {
    if (state.deck.length === 0 || state.drawn.length > 0) {
      state.deck = createShuffledDeck(getEffectiveConfig(), state.allowReversed);
    }
    state.drawn = [];
    renderStackView();
    switchView('stack');
  }

  function drawNextCardFromDeck() {
    if (state.deck.length === 0) return null;
    const card = state.deck.shift();
    card.drawnOrder = state.drawn.length + 1;
    card.revealed = false;
    state.drawn.push(card);
    preloadCardFront(card, config);
    return card;
  }

  /* ===================== SINGLE STACK VIEW (กองเดียว จับใบบนสุด) ===================== */
  function renderStackView() {
    const mode = getSelectedMode();
    const isFree = mode.count === null;
    const totalPool = state.deck.length + state.drawn.length;
    const target = isFree ? null : Math.min(mode.count, totalPool);

    renderCardBack(els.stackBackCanvas, config, 360, 540, state.theme);

    if (isFree) {
      els.stackProgress.textContent = `จั่วแล้ว ${state.drawn.length} ใบ`;
      els.stackHint.textContent =
        state.deck.length > 0
          ? 'กดสับไพ่ได้ตามใจชอบ แล้วแตะกองไพ่เพื่อจั่วใบบนสุด'
          : 'จั่วครบทั้งสำรับแล้ว กดเปิดโต๊ะไพ่เพื่อดูภาพ';
      els.stackGoTableBtn.hidden = state.drawn.length === 0;
      els.stackGoTableBtn.textContent = `เปิดโต๊ะไพ่ (${state.drawn.length} ใบ) →`;
    } else {
      els.stackProgress.textContent = `จั่วแล้ว ${state.drawn.length} / ${target} ใบ`;
      els.stackHint.textContent =
        state.drawn.length < target
          ? `กดสับไพ่ได้ตามใจชอบ แล้วจั่วใบบนสุดอีก ${target - state.drawn.length} ใบ`
          : 'จั่วครบแล้ว กำลังวางไพ่ลงโต๊ะ...';
      els.stackGoTableBtn.hidden = true;
    }

    els.stackRemaining.textContent = `เหลือไพ่ในกอง ${state.deck.length} ใบ`;
    const canDraw = state.deck.length > 0 && (isFree || state.drawn.length < target);
    els.stackDeckBtn.disabled = !canDraw;
    els.stackDrawTopBtn.disabled = !canDraw;
    els.stackShuffleBtn.disabled = state.deck.length < 2;
  }

  function handleStackDrawTop() {
    const mode = getSelectedMode();
    const isFree = mode.count === null;
    const target = isFree ? null : Math.min(mode.count, state.deck.length + state.drawn.length);

    if (state.deck.length === 0) return;
    if (!isFree && state.drawn.length >= target) return;

    const card = drawNextCardFromDeck();
    if (!card) return;

    els.stackDeckBtn.classList.remove('dealing');
    void els.stackDeckBtn.offsetWidth;
    els.stackDeckBtn.classList.add('dealing');

    renderStackView();

    if (!isFree && state.drawn.length >= target) {
      setTimeout(() => {
        renderTableView();
        switchView('table');
      }, 240);
    }
  }

  function handleStackShuffle() {
    if (state.deck.length < 2) return;
    state.deck = reshuffleRemaining(state.deck, state.allowReversed);
    els.stackDeckBtn.classList.remove('shuffling');
    void els.stackDeckBtn.offsetWidth;
    els.stackDeckBtn.classList.add('shuffling');
    showToast(`สับกองไพ่แล้ว (เหลือ ${state.deck.length} ใบ)`);
  }

  /* ===================== TABLE VIEW (โต๊ะไพ่) ===================== */
  function getSpreadClass() {
    const mode = getSelectedMode();
    if (mode.count === null) return 'spread-free';
    return `spread-${mode.count}`;
  }

  function renderTableView() {
    const mode = getSelectedMode();
    const isFree = mode.count === null;

    els.tableTitle.textContent = isFree
      ? `โหมดจับไปเรื่อย (${state.drawn.length} / ${state.drawn.length + state.deck.length} ใบ)`
      : `โหมด ${mode.label}`;

    els.freeBar.hidden = !isFree;
    if (isFree) {
      const remaining = state.deck.length;
      els.freeDrawBtn.disabled = remaining === 0;
      els.freeDrawBtn.textContent =
        remaining > 0 ? `+ จั่วใบบนสุดเพิ่ม 1 ใบ (เหลือ ${remaining})` : 'จั่วครบทั้งสำรับแล้ว';
      els.freeReshuffleBtn.disabled = remaining < 2;
    }

    const allRevealed = state.drawn.length > 0 && state.drawn.every((c) => c.revealed);
    els.flipAllBtn.textContent = allRevealed ? 'เปิดครบทุกใบแล้ว' : 'เปิดทั้งหมด';
    els.flipAllBtn.disabled = allRevealed;

    els.tableGrid.className = `table-grid ${getSpreadClass()}`;
    els.tableGrid.innerHTML = '';

    state.drawn.forEach((card, index) => {
      const slot = buildCardSlot(card, index);
      els.tableGrid.appendChild(slot);
    });
  }

  function buildCardSlot(card, index) {
    const slot = document.createElement('div');
    slot.className = `card-slot${card.revealed ? ' is-flipped' : ''}`;
    slot.dataset.index = String(index);

    const inner = document.createElement('div');
    inner.className = 'card-inner';

    const backFace = document.createElement('div');
    backFace.className = 'card-face card-back';
    const backCanvas = document.createElement('canvas');
    backCanvas.className = 'card-canvas';
    renderCardBack(backCanvas, config, 320, 480, state.theme);
    const backShield = document.createElement('div');
    backShield.className = 'card-shield';
    backFace.appendChild(backCanvas);
    backFace.appendChild(backShield);

    const frontFace = document.createElement('div');
    frontFace.className = 'card-face card-front';
    const frontCanvas = document.createElement('canvas');
    frontCanvas.className = 'card-canvas';
    if (card.revealed) {
      renderCardFront(frontCanvas, card, config, 480, 720);
    }
    const frontShield = document.createElement('div');
    frontShield.className = 'card-shield';
    frontFace.appendChild(frontCanvas);
    frontFace.appendChild(frontShield);

    inner.appendChild(backFace);
    inner.appendChild(frontFace);

    const meta = document.createElement('div');
    meta.className = 'card-meta';
    if (state.showOrderBadge) {
      const badge = document.createElement('span');
      badge.className = 'order-badge';
      badge.textContent = `#${card.drawnOrder}`;
      meta.appendChild(badge);
    }
    if (card.revealed && card.reversed) {
      const revTag = document.createElement('span');
      revTag.className = 'reversed-badge';
      revTag.textContent = 'กลับหัว';
      meta.appendChild(revTag);
    }

    slot.appendChild(inner);
    slot.appendChild(meta);

    slot.addEventListener('click', () => {
      if (!card.revealed) {
        card.revealed = true;
        renderCardFront(frontCanvas, card, config, 480, 720);
        slot.classList.add('is-flipped');

        if (card.reversed && !meta.querySelector('.reversed-badge')) {
          const revTag = document.createElement('span');
          revTag.className = 'reversed-badge';
          revTag.textContent = 'กลับหัว';
          meta.appendChild(revTag);
        }

        const allRevealed = state.drawn.every((c) => c.revealed);
        if (allRevealed) {
          els.flipAllBtn.textContent = 'เปิดครบทุกใบแล้ว';
          els.flipAllBtn.disabled = true;
        }
      } else {
        openLightbox(index);
      }
    });

    return slot;
  }

  function flipAllCards() {
    let flippedAny = false;
    state.drawn.forEach((card, idx) => {
      if (!card.revealed) {
        card.revealed = true;
        flippedAny = true;
        const slot = els.tableGrid.querySelector(`.card-slot[data-index="${idx}"]`);
        if (slot) {
          const frontCanvas = slot.querySelector('.card-front .card-canvas');
          if (frontCanvas) {
            renderCardFront(frontCanvas, card, config, 480, 720);
          }
          setTimeout(() => {
            slot.classList.add('is-flipped');
            if (card.reversed) {
              const meta = slot.querySelector('.card-meta');
              if (meta && !meta.querySelector('.reversed-badge')) {
                const revTag = document.createElement('span');
                revTag.className = 'reversed-badge';
                revTag.textContent = 'กลับหัว';
                meta.appendChild(revTag);
              }
            }
          }, idx * 70);
        }
      }
    });

    if (flippedAny) {
      els.flipAllBtn.textContent = 'เปิดครบทุกใบแล้ว';
      els.flipAllBtn.disabled = true;
    }
  }

  /* ===================== SETTINGS MODAL ===================== */
  function openSettings() {
    els.settingsModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeSettings() {
    els.settingsModal.hidden = true;
    document.body.style.overflow = '';
  }

  /* ===================== LIGHTBOX (ขยายดูภาพเต็มจอ) ===================== */
  function openLightbox(index) {
    state.lightboxIndex = index;
    state.lightboxZoomed = false;
    els.lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    renderLightboxCard();
  }

  function closeLightbox() {
    els.lightbox.hidden = true;
    state.lightboxIndex = -1;
    state.lightboxZoomed = false;
    els.lightboxCanvasWrap.classList.remove('zoomed');
    document.body.style.overflow = '';
  }

  function findNextRevealedIndex(startIdx, step) {
    const n = state.drawn.length;
    if (n <= 1) return startIdx;
    let idx = startIdx;
    for (let i = 0; i < n; i++) {
      idx = (idx + step + n) % n;
      if (state.drawn[idx].revealed) return idx;
    }
    return startIdx;
  }

  function renderLightboxCard() {
    const card = state.drawn[state.lightboxIndex];
    if (!card) return;

    const revText = card.reversed ? ' • กลับหัว' : '';
    els.lightboxTitle.textContent = `ลำดับที่ #${card.drawnOrder}${revText}`;
    els.lightboxCanvasWrap.classList.toggle('zoomed', state.lightboxZoomed);
    els.lightboxZoomBtn.textContent = state.lightboxZoomed ? 'ย่อขนาดปกติ' : 'ขยายดูรายละเอียด';

    const revealedCount = state.drawn.filter((c) => c.revealed).length;
    els.lightboxPrev.hidden = revealedCount <= 1;
    els.lightboxNext.hidden = revealedCount <= 1;

    renderCardFront(els.lightboxCanvas, card, config, 800, 1200);
  }

  function bindEvents() {
    els.themeBtn.addEventListener('click', () => {
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    els.settingsBtn.addEventListener('click', openSettings);
    els.settingsCloseBtn.addEventListener('click', closeSettings);
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) closeSettings();
    });

    els.reversedToggle.checked = state.allowReversed;
    els.reversedToggle.addEventListener('change', (e) => {
      state.allowReversed = e.target.checked;
      try {
        localStorage.setItem('tarot108_reversed', state.allowReversed ? '1' : '0');
      } catch (_) {}
      if (state.view === 'setup') {
        triggerShuffleDeck(false);
      }
    });

    els.orderToggle.checked = state.showOrderBadge;
    els.orderToggle.addEventListener('change', (e) => {
      state.showOrderBadge = e.target.checked;
      try {
        localStorage.setItem('tarot108_order_badge', state.showOrderBadge ? '1' : '0');
      } catch (_) {}
      if (state.view === 'table') {
        renderTableView();
      }
    });

    els.shuffleBtn.addEventListener('click', () => triggerShuffleDeck(true));
    els.startBtn.addEventListener('click', startSession);

    // Single Stack View actions
    els.stackBackBtn.addEventListener('click', () => {
      triggerShuffleDeck(false);
      switchView('setup');
    });
    els.stackGoTableBtn.addEventListener('click', () => {
      if (state.drawn.length === 0) return;
      renderTableView();
      switchView('table');
    });
    els.stackDeckBtn.addEventListener('click', handleStackDrawTop);
    els.stackDrawTopBtn.addEventListener('click', handleStackDrawTop);
    els.stackShuffleBtn.addEventListener('click', handleStackShuffle);

    // Table View actions
    els.flipAllBtn.addEventListener('click', flipAllCards);
    els.restartBtn.addEventListener('click', () => {
      triggerShuffleDeck(false);
      switchView('setup');
    });

    // Free Draw bar
    els.freeDrawBtn.addEventListener('click', () => {
      const card = drawNextCardFromDeck();
      if (!card) return;
      renderTableView();
      const lastSlot = els.tableGrid.lastElementChild;
      if (lastSlot) {
        lastSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });

    els.freeReshuffleBtn.addEventListener('click', () => {
      if (state.deck.length < 2) return;
      state.deck = reshuffleRemaining(state.deck, state.allowReversed);
      showToast(`สับกองที่เหลือ ${state.deck.length} ใบแล้ว`);
    });

    // Lightbox events
    els.lightboxClose.addEventListener('click', closeLightbox);
    els.lightbox.addEventListener('click', (e) => {
      if (e.target === els.lightbox) closeLightbox();
    });
    els.lightboxPrev.addEventListener('click', () => {
      state.lightboxIndex = findNextRevealedIndex(state.lightboxIndex, -1);
      state.lightboxZoomed = false;
      renderLightboxCard();
    });
    els.lightboxNext.addEventListener('click', () => {
      state.lightboxIndex = findNextRevealedIndex(state.lightboxIndex, 1);
      state.lightboxZoomed = false;
      renderLightboxCard();
    });
    els.lightboxZoomBtn.addEventListener('click', () => {
      state.lightboxZoomed = !state.lightboxZoomed;
      renderLightboxCard();
    });
    els.lightboxCanvasWrap.addEventListener('click', () => {
      state.lightboxZoomed = !state.lightboxZoomed;
      renderLightboxCard();
    });

    let touchStartX = 0;
    els.lightboxStage.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
      },
      { passive: true }
    );
    els.lightboxStage.addEventListener(
      'touchend',
      (e) => {
        if (state.lightboxZoomed || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 48) {
          state.lightboxIndex = findNextRevealedIndex(state.lightboxIndex, dx < 0 ? 1 : -1);
          renderLightboxCard();
        }
      },
      { passive: true }
    );

    document.addEventListener('keydown', (e) => {
      if (!els.settingsModal.hidden && e.key === 'Escape') {
        closeSettings();
        return;
      }
      if (els.lightbox.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') els.lightboxPrev.click();
      if (e.key === 'ArrowRight') els.lightboxNext.click();
    });
  }

  function init() {
    initProtection();

    els.appTitle = document.getElementById('appTitle');
    els.appSubtitle = document.getElementById('appSubtitle');
    els.themeBtn = document.getElementById('themeBtn');
    els.settingsBtn = document.getElementById('settingsBtn');
    els.settingsModal = document.getElementById('settingsModal');
    els.settingsCloseBtn = document.getElementById('settingsCloseBtn');

    els.setupView = document.getElementById('setupView');
    els.stackView = document.getElementById('stackView');
    els.tableView = document.getElementById('tableView');

    els.setupDeckVisual = document.getElementById('setupDeckVisual');
    els.setupBackCanvas = document.getElementById('setupBackCanvas');
    els.deckReadyStatus = document.getElementById('deckReadyStatus');
    els.modeGrid = document.getElementById('modeGrid');
    els.reversedToggle = document.getElementById('reversedToggle');
    els.orderToggle = document.getElementById('orderToggle');
    els.shuffleBtn = document.getElementById('shuffleBtn');
    els.startBtn = document.getElementById('startBtn');

    els.stackBackBtn = document.getElementById('stackBackBtn');
    els.stackGoTableBtn = document.getElementById('stackGoTableBtn');
    els.stackProgress = document.getElementById('stackProgress');
    els.stackHint = document.getElementById('stackHint');
    els.stackDeckBtn = document.getElementById('stackDeckBtn');
    els.stackBackCanvas = document.getElementById('stackBackCanvas');
    els.stackRemaining = document.getElementById('stackRemaining');
    els.stackShuffleBtn = document.getElementById('stackShuffleBtn');
    els.stackDrawTopBtn = document.getElementById('stackDrawTopBtn');

    els.tableTitle = document.getElementById('tableTitle');
    els.flipAllBtn = document.getElementById('flipAllBtn');
    els.restartBtn = document.getElementById('restartBtn');
    els.tableGrid = document.getElementById('tableGrid');

    els.freeBar = document.getElementById('freeBar');
    els.freeDrawBtn = document.getElementById('freeDrawBtn');
    els.freeReshuffleBtn = document.getElementById('freeReshuffleBtn');

    els.lightbox = document.getElementById('lightbox');
    els.lightboxTitle = document.getElementById('lightboxTitle');
    els.lightboxClose = document.getElementById('lightboxClose');
    els.lightboxStage = document.getElementById('lightboxStage');
    els.lightboxCanvasWrap = document.getElementById('lightboxCanvasWrap');
    els.lightboxCanvas = document.getElementById('lightboxCanvas');
    els.lightboxPrev = document.getElementById('lightboxPrev');
    els.lightboxNext = document.getElementById('lightboxNext');
    els.lightboxZoomBtn = document.getElementById('lightboxZoomBtn');

    els.toast = document.getElementById('toast');

    els.appTitle.textContent = config.APP_TITLE || 'สำรับไพ่ ๑๐๘';
    els.appSubtitle.textContent = config.APP_SUBTITLE || '';
    document.title = els.appTitle.textContent;

    let savedTheme = 'dark';
    try {
      savedTheme = localStorage.getItem('tarot108_theme') || 'dark';
      const rev = localStorage.getItem('tarot108_reversed');
      if (rev === '1' || rev === '0') state.allowReversed = rev === '1';
      const ord = localStorage.getItem('tarot108_order_badge');
      if (ord === '1' || ord === '0') state.showOrderBadge = ord === '1';
    } catch (_) {}

    setTheme(savedTheme);

    // โหลดแผนที่ชื่อไฟล์ไพ่และหลังไพ่ทั้ง 2 โหมดล่วงหน้า
    loadCardIndex(config);
    getAvailableCardIds(config).then((ids) => {
      state.availableCardIds = ids;
      if (els.deckReadyStatus && ids.length > 0) {
        els.deckReadyStatus.textContent = `ไพ่พร้อมใช้งาน ${ids.length} ใบ`;
      }
      if (ids.length > 0) {
        triggerShuffleDeck(false);
      }
    });

    preloadBackImages(config);
    getBackImage(config, state.theme).then(() => {
      renderCardBack(els.setupBackCanvas, config, 360, 540, state.theme);
    });

    renderModeSelector();
    updateStartButtonLabel();
    triggerShuffleDeck(false);
    bindEvents();
    switchView('setup');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
