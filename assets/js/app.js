/**
 * ตัวควบคุมหลักของเว็บแอพจับไพ่ 108 ใบ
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
    view: 'setup', // 'setup' | 'pick' | 'table'
    modeId: '3',
    readyOnly: Boolean(config.READY_ONLY_MODE),
    availableCardIds: [],
    allowReversed: Boolean(config.DEFAULT_ALLOW_REVERSED),
    showOrderBadge: Boolean(config.DEFAULT_SHOW_ORDER_BADGE),
    drawStyle: config.DEFAULT_DRAW_STYLE || 'pick',
    theme: 'dark', // 'dark' | 'light'
    deck: [], // ไพ่ที่เหลือในกอง
    drawn: [], // ไพ่ที่ถูกจั่วขึ้นมาแล้ว
    shuffleCount: 0,
    lightboxIndex: -1,
    lightboxZoomed: false,
  };

  // DOM refs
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
    if (els.cardRibbon) {
      els.cardRibbon.querySelectorAll('.ribbon-card .card-canvas').forEach((canvas) => {
        renderCardBack(canvas, config, 200, 300, state.theme);
      });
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
    if (state.drawStyle === 'stack') {
      els.startBtn.textContent =
        mode.count === null
          ? 'เริ่มกองไพ่เดียว (จั่วใบบนสุดไปเรื่อย)'
          : `เริ่มกองไพ่เดียว (จั่วใบบนสุด ${mode.count} ใบ)`;
      return;
    }
    if (mode.count === null) {
      els.startBtn.textContent = 'เริ่มสับไพ่และจั่วทีละใบ';
    } else if (state.drawStyle === 'quick') {
      els.startBtn.textContent = `สับและสุ่มไพ่ ${mode.count} ใบทันที`;
    } else {
      els.startBtn.textContent = `สับไพ่และเลือกหยิบ ${mode.count} ใบ`;
    }
  }

  function setDrawStyle(style) {
    state.drawStyle = style;
    if (els.styleStackBtn) els.styleStackBtn.classList.toggle('active', style === 'stack');
    if (els.stylePickBtn) els.stylePickBtn.classList.toggle('active', style === 'pick');
    if (els.styleQuickBtn) els.styleQuickBtn.classList.toggle('active', style === 'quick');
    updateStartButtonLabel();
    try {
      localStorage.setItem('tarot108_draw_style', style);
    } catch (_) {}
  }

  function switchView(nextView) {
    state.view = nextView;
    els.setupView.hidden = nextView !== 'setup';
    els.pickView.hidden = nextView !== 'pick';
    if (els.stackView) els.stackView.hidden = nextView !== 'stack';
    els.tableView.hidden = nextView !== 'table';
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function getEffectiveConfig() {
    if (state.readyOnly && state.availableCardIds.length > 0) {
      return {
        ...config,
        READY_ONLY_MODE: true,
        READY_LIST: state.availableCardIds,
      };
    }
    return {
      ...config,
      READY_ONLY_MODE: Boolean(config.READY_ONLY_MODE && state.readyOnly),
    };
  }

  function triggerShuffleDeck(withFeedback) {
    state.deck = createShuffledDeck(getEffectiveConfig(), state.allowReversed);
    state.drawn = [];
    state.shuffleCount += 1;

    if (withFeedback) {
      els.setupDeckVisual.classList.remove('shuffling');
      void els.setupDeckVisual.offsetWidth;
      els.setupDeckVisual.classList.add('shuffling');
      showToast(`สับสำรับครบ ${state.deck.length} ใบแล้ว`);
    }
  }

  function startSession() {
    if (state.deck.length === 0 || state.drawn.length > 0) {
      state.deck = createShuffledDeck(getEffectiveConfig(), state.allowReversed);
    }
    state.drawn = [];

    const mode = getSelectedMode();
    const targetCount = mode.count === null ? null : Math.min(mode.count, state.deck.length);

    if (state.drawStyle === 'stack') {
      renderStackView();
      switchView('stack');
      return;
    }

    if (targetCount === null) {
      // โหมดจับไปเรื่อย: เข้าหน้าโต๊ะและจั่วใบแรกให้ทันที 1 ใบ
      drawNextCardFromDeck();
      renderTableView();
      switchView('table');
      return;
    }

    if (state.drawStyle === 'quick') {
      for (let i = 0; i < targetCount; i++) {
        drawNextCardFromDeck();
      }
      renderTableView();
      switchView('table');
    } else {
      renderPickView();
      switchView('pick');
    }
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

  function drawSpecificCardFromDeck(deckIndex) {
    if (deckIndex < 0 || deckIndex >= state.deck.length) return null;
    const [card] = state.deck.splice(deckIndex, 1);
    card.drawnOrder = state.drawn.length + 1;
    card.revealed = false;
    state.drawn.push(card);
    preloadCardFront(card, config);
    return card;
  }

  /* ===================== PICK VIEW (เลือกหยิบเองจากกองคลี่) ===================== */
  function renderPickView() {
    const mode = getSelectedMode();
    const target = Math.min(mode.count, state.deck.length + state.drawn.length);
    els.pickProgress.textContent = `เลือกแล้ว ${state.drawn.length} / ${target} ใบ`;
    els.pickHint.textContent =
      state.drawn.length < target
        ? `เลื่อนกองไพ่แล้วแตะเลือกอีก ${target - state.drawn.length} ใบ`
        : 'เลือกครบแล้ว กำลังวางไพ่ลงโต๊ะ...';

    els.cardRibbon.innerHTML = '';
    const frag = document.createDocumentFragment();

    state.deck.forEach((card, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ribbon-card';
      item.setAttribute('aria-label', `เลือกไพ่ใบที่ ${idx + 1} ในกอง`);

      const canvas = document.createElement('canvas');
      canvas.className = 'card-canvas';
      renderCardBack(canvas, config, 200, 300, state.theme);

      const shield = document.createElement('div');
      shield.className = 'card-shield';

      item.appendChild(canvas);
      item.appendChild(shield);

      item.addEventListener('click', () => {
        if (item.classList.contains('picked')) return;
        const currentTarget = Math.min(mode.count, state.deck.length + state.drawn.length);
        if (state.drawn.length >= currentTarget) return;

        item.classList.add('picked');
        const realIdx = state.deck.findIndex((c) => c.id === card.id);
        if (realIdx !== -1) {
          drawSpecificCardFromDeck(realIdx);
        }

        els.pickProgress.textContent = `เลือกแล้ว ${state.drawn.length} / ${currentTarget} ใบ`;

        if (state.drawn.length >= currentTarget) {
          setTimeout(() => {
            renderTableView();
            switchView('table');
          }, 220);
        } else {
          els.pickHint.textContent = `เลื่อนกองไพ่แล้วแตะเลือกอีก ${
            currentTarget - state.drawn.length
          } ใบ`;
        }
      });

      frag.appendChild(item);
    });

    els.cardRibbon.appendChild(frag);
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
          ? 'กดสับไพ่กี่ครั้งก็ได้ แล้วแตะกองไพ่เพื่อจั่วใบบนสุด'
          : 'จั่วครบทั้งสำรับแล้ว กดไปที่โต๊ะไพ่เพื่อเปิดดู';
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
        remaining > 0 ? `+ จั่วเพิ่ม 1 ใบ (เหลือ ${remaining})` : 'จั่วครบทั้งสำรับแล้ว';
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

    // หน้าหลังไพ่
    const backFace = document.createElement('div');
    backFace.className = 'card-face card-back';
    const backCanvas = document.createElement('canvas');
    backCanvas.className = 'card-canvas';
    renderCardBack(backCanvas, config, 320, 480, state.theme);
    const backShield = document.createElement('div');
    backShield.className = 'card-shield';
    backFace.appendChild(backCanvas);
    backFace.appendChild(backShield);

    // หน้าไพ่จริง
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

    // ป้ายลำดับการจั่ว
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

    if (els.readyOnlyToggle) {
      els.readyOnlyToggle.checked = state.readyOnly;
      els.readyOnlyToggle.addEventListener('change', (e) => {
        state.readyOnly = e.target.checked;
        triggerShuffleDeck(false);
        showToast(
          state.readyOnly && state.availableCardIds.length > 0
            ? `สลับเป็นสุ่มเฉพาะ ${state.availableCardIds.length} ใบที่มีภาพแล้ว`
            : `สลับเป็นสุ่มครบทั้ง ${config.TOTAL_CARDS} ใบ`
        );
      });
    }

    els.reversedToggle.checked = state.allowReversed;
    els.reversedToggle.addEventListener('change', (e) => {
      state.allowReversed = e.target.checked;
      triggerShuffleDeck(false);
    });

    els.orderToggle.checked = state.showOrderBadge;
    els.orderToggle.addEventListener('change', (e) => {
      state.showOrderBadge = e.target.checked;
    });

    if (els.styleStackBtn) {
      els.styleStackBtn.addEventListener('click', () => setDrawStyle('stack'));
    }

    els.stylePickBtn.addEventListener('click', () => setDrawStyle('pick'));
    els.styleQuickBtn.addEventListener('click', () => setDrawStyle('quick'));

    // Single Stack View actions
    if (els.stackBackBtn) {
      els.stackBackBtn.addEventListener('click', () => {
        triggerShuffleDeck(false);
        switchView('setup');
      });
    }
    if (els.stackGoTableBtn) {
      els.stackGoTableBtn.addEventListener('click', () => {
        if (state.drawn.length === 0) return;
        renderTableView();
        switchView('table');
      });
    }
    if (els.stackDeckBtn) {
      els.stackDeckBtn.addEventListener('click', handleStackDrawTop);
    }
    if (els.stackDrawTopBtn) {
      els.stackDrawTopBtn.addEventListener('click', handleStackDrawTop);
    }
    if (els.stackShuffleBtn) {
      els.stackShuffleBtn.addEventListener('click', handleStackShuffle);
    }

    els.shuffleBtn.addEventListener('click', () => triggerShuffleDeck(true));
    els.startBtn.addEventListener('click', startSession);

    // Pick View actions
    els.pickBackBtn.addEventListener('click', () => switchView('setup'));
    els.pickQuickBtn.addEventListener('click', () => {
      const mode = getSelectedMode();
      const target = Math.min(mode.count, state.deck.length + state.drawn.length);
      while (state.drawn.length < target && state.deck.length > 0) {
        drawNextCardFromDeck();
      }
      renderTableView();
      switchView('table');
    });

    // Table View actions
    els.flipAllBtn.addEventListener('click', flipAllCards);
    els.orderTableToggle.addEventListener('click', () => {
      state.showOrderBadge = !state.showOrderBadge;
      els.orderToggle.checked = state.showOrderBadge;
      els.orderTableToggle.classList.toggle('active', state.showOrderBadge);
      renderTableView();
    });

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

    // ปัดซ้าย-ขวาใน Lightbox บนมือถือ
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
    els.setupView = document.getElementById('setupView');
    els.pickView = document.getElementById('pickView');
    els.stackView = document.getElementById('stackView');
    els.tableView = document.getElementById('tableView');

    els.setupDeckVisual = document.getElementById('setupDeckVisual');
    els.setupBackCanvas = document.getElementById('setupBackCanvas');
    els.modeGrid = document.getElementById('modeGrid');
    els.readyOnlyToggle = document.getElementById('readyOnlyToggle');
    els.readyOnlyLabel = document.getElementById('readyOnlyLabel');
    els.reversedToggle = document.getElementById('reversedToggle');
    els.orderToggle = document.getElementById('orderToggle');
    els.styleStackBtn = document.getElementById('styleStackBtn');
    els.stylePickBtn = document.getElementById('stylePickBtn');
    els.styleQuickBtn = document.getElementById('styleQuickBtn');
    els.shuffleBtn = document.getElementById('shuffleBtn');
    els.startBtn = document.getElementById('startBtn');

    els.pickBackBtn = document.getElementById('pickBackBtn');
    els.pickQuickBtn = document.getElementById('pickQuickBtn');
    els.pickProgress = document.getElementById('pickProgress');
    els.pickHint = document.getElementById('pickHint');
    els.cardRibbon = document.getElementById('cardRibbon');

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
    els.orderTableToggle = document.getElementById('orderTableToggle');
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
    } catch (_) {}
    setTheme(savedTheme);

    let savedDrawStyle = state.drawStyle;
    try {
      const storedStyle = localStorage.getItem('tarot108_draw_style');
      if (storedStyle === 'stack' || storedStyle === 'pick' || storedStyle === 'quick') {
        savedDrawStyle = storedStyle;
      }
    } catch (_) {}
    setDrawStyle(savedDrawStyle);
    els.orderTableToggle.classList.toggle('active', state.showOrderBadge);

    // โหลดแผนที่ชื่อไฟล์ไพ่และภาพหลังไพ่ทั้ง 2 โหมดล่วงหน้า
    loadCardIndex(config);
    getAvailableCardIds(config).then((ids) => {
      state.availableCardIds = ids;
      if (els.readyOnlyLabel) {
        els.readyOnlyLabel.textContent =
          ids.length > 0
            ? `สุ่มเฉพาะใบที่มีภาพแล้ว (พบ ${ids.length} ใบ)`
            : 'สุ่มเฉพาะใบที่มีภาพแล้ว';
      }
      // ถ้าเพิ่งอัปภาพบางส่วน (1..107 ใบ) ให้เปิดโหมดสุ่มเฉพาะใบที่มีภาพให้อัตโนมัติเพื่อให้ทดสอบเห็นภาพจริงทันที
      if (ids.length > 0 && ids.length < (Number(config.TOTAL_CARDS) || 108)) {
        state.readyOnly = true;
        if (els.readyOnlyToggle) els.readyOnlyToggle.checked = true;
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
