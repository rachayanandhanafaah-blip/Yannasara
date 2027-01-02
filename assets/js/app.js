/**
 * ตัวควบคุมหลักของเว็บแอพจับไพ่ ญาณสาร (108 ใบ)
 * - กองไพ่เดียว จับใบบนสุดเสมอเป็นมาตรฐานทั้งแอพ (เน้นเห็นไพ่เต็มจอ เมนูอยู่ด้านล่างสุด)
 * - โหมดจับไปเรื่อย: เริ่มจากไพ่คว่ำ กดจับแล้วหงายหน้าไพ่ทันที ทีละใบ มีปุ่มสุ่มเพิ่มและหน้าสรุป (จำกัดสูงสุดตาม FREE_DRAW_MAX เพื่อความลื่นไหล)
 * - สุ่มเฉพาะใบที่มีภาพอัปโหลดแล้วโดยอัตโนมัติ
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

  const PRESET_MODES = [
    { id: '1', label: '1 ใบ', count: 1 },
    { id: '3', label: '3 ใบ', count: 3 },
    { id: '5', label: '5 ใบ', count: 5 },
    { id: '7', label: '7 ใบ', count: 7 },
    { id: '10', label: '10 ใบ', count: 10 },
    { id: '11', label: '11 ใบ', count: 11 },
    { id: '12', label: '12 ใบ', count: 12 },
  ];

  // ผังตำแหน่งไพ่สำหรับแต่ละโหมด (รองรับหลายผังย่อยในโหมด 3, 5, 7 ใบ)
  const SPREAD_VARIANTS = {
    1: [
      {
        id: 'daily',
        label: 'ธรรมสารประจำรอบ',
        positions: [
          { title: 'ธรรมสารประจำรอบ', desc: 'แก่นของเรื่อง หรือสิ่งที่ควรตระหนักในเวลานี้' },
        ],
      },
    ],
    3: [
      {
        id: 'dhamma',
        label: 'เหตุ–สติ–ผล',
        positions: [
          { title: 'เหตุที่ก่อ', desc: 'ต้นเหตุหรือปัจจัยที่ทำให้เกิดเรื่องนี้' },
          { title: 'สติตอนนี้', desc: 'จุดที่ยืนอยู่และสิ่งที่ควรทำในปัจจุบัน' },
          { title: 'ผลที่ตามมา', desc: 'แนวโน้มและผลลัพธ์ที่จะเกิดขึ้นข้างหน้า' },
        ],
      },
      {
        id: 'timeline',
        label: 'อดีต–ปัจจุบัน–อนาคต',
        positions: [
          { title: 'อดีต', desc: 'เรื่องราวที่ผ่านมาแล้วและยังส่งผลอยู่' },
          { title: 'ปัจจุบัน', desc: 'สถานการณ์จริงที่กำลังเผชิญอยู่ตอนนี้' },
          { title: 'อนาคต', desc: 'ทิศทางที่จะคลี่คลายต่อไปข้างหน้า' },
        ],
      },
      {
        id: 'choice',
        label: 'ตัดสินใจ A / B',
        positions: [
          { title: 'สภาพใจตอนนี้', desc: 'จุดตั้งต้นและความพร้อมของเราในตอนนี้' },
          { title: 'หากเลือกทาง A', desc: 'แนวโน้มและบรรยากาศถ้าเลือกทางเลือกแรก' },
          { title: 'หากเลือกทาง B', desc: 'แนวโน้มและบรรยากาศถ้าเลือกทางเลือกที่สอง' },
        ],
      },
    ],
    5: [
      {
        id: 'deep',
        label: 'เจาะลึก 1 ประเด็น',
        positions: [
          { title: 'แก่นเรื่อง', desc: 'สถานการณ์จริงที่เป็นอยู่ตอนนี้' },
          { title: 'แรงหนุน', desc: 'จุดแข็งหรือสิ่งที่เกื้อหนุนอยู่' },
          { title: 'อุปสรรค', desc: 'สิ่งที่ฉุดรั้งหรือจุดที่ยังมองไม่เห็น' },
          { title: 'คำแนะนำ', desc: 'ท่าทีหรือก้าวต่อไปที่เหมาะสม' },
          { title: 'บทสรุป', desc: 'ผลลัพธ์ปลายทางหากเดินตามแนวทางนี้' },
        ],
      },
      {
        id: 'relation',
        label: 'ความสัมพันธ์',
        positions: [
          { title: 'ใจเรา', desc: 'ความรู้สึกและมุมมองจากฝั่งเรา' },
          { title: 'ใจเขา', desc: 'ความรู้สึกและมุมมองจากอีกฝ่าย' },
          { title: 'จุดเชื่อมโยง', desc: 'สิ่งดีงามหรือแรงดึงดูดที่เชื่อมกันอยู่' },
          { title: 'อุปสรรค', desc: 'สิ่งที่ต้องระวังหรือทำความเข้าใจร่วมกัน' },
          { title: 'ทิศทางร่วมกัน', desc: 'แนวโน้มของความสัมพันธ์ในระยะถัดไป' },
        ],
      },
    ],
    7: [
      {
        id: 'seven_dim',
        label: 'เจาะลึก 7 มิติ',
        positions: [
          { title: 'ตัวตนตอนนี้', desc: 'ความรู้สึกและสภาพจิตใจของเรา' },
          { title: 'รากจากอดีต', desc: 'เหตุเดิมที่ยังส่งผลมาถึงปัจจุบัน' },
          { title: 'รอบข้าง', desc: 'สถานการณ์ภายนอกและผู้ที่เกี่ยวข้อง' },
          { title: 'สิ่งที่ควรทำ', desc: 'แนวทางที่ควรลงมือหรือรักษาไว้' },
          { title: 'สิ่งที่ควรวาง', desc: 'เรื่องที่ควรระวังหรือปล่อยวางลง' },
          { title: 'จุดเปลี่ยน', desc: 'จังหวะสำคัญที่กำลังจะเข้ามา' },
          { title: 'ปลายทาง', desc: 'บทสรุปของเรื่องราวในรอบนี้' },
        ],
      },
      {
        id: 'weekly',
        label: 'รายสัปดาห์ 7 วัน',
        positions: [
          { title: 'วันจันทร์', desc: 'พลังงานและข้อควรตระหนักประจำวันจันทร์' },
          { title: 'วันอังคาร', desc: 'พลังงานและข้อควรตระหนักประจำวันอังคาร' },
          { title: 'วันพุธ', desc: 'พลังงานและข้อควรตระหนักประจำวันพุธ' },
          { title: 'วันพฤหัสบดี', desc: 'พลังงานและข้อควรตระหนักประจำวันพฤหัสบดี' },
          { title: 'วันศุกร์', desc: 'พลังงานและข้อควรตระหนักประจำวันศุกร์' },
          { title: 'วันเสาร์', desc: 'พลังงานและข้อควรตระหนักประจำวันเสาร์' },
          { title: 'วันอาทิตย์', desc: 'พลังงานและข้อควรตระหนักประจำวันอาทิตย์' },
        ],
      },
    ],
    10: [
      {
        id: 'cross10',
        label: 'ผัง 10 ใบ',
        positions: [
          { title: 'สถานการณ์หลัก', desc: 'ภาพรวมของเรื่องที่ถามในเวลานี้' },
          { title: 'บททดสอบ', desc: 'สิ่งที่เข้ามาพาดขวางหรือท้าทาย' },
          { title: 'รากฐานในใจ', desc: 'ความรู้สึกหรือแรงจูงใจลึกๆ' },
          { title: 'อดีตใกล้ตัว', desc: 'เหตุการณ์ที่เพิ่งผ่านพ้นไป' },
          { title: 'เป้าหมาย', desc: 'สิ่งที่ตั้งใจหรือคาดหวังไว้' },
          { title: 'อนาคตอันใกล้', desc: 'แนวโน้มที่จะเกิดขึ้นในระยะใกล้' },
          { title: 'พลังของตน', desc: 'ท่าทีและศักยภาพของตัวเราเอง' },
          { title: 'สิ่งแวดล้อม', desc: 'คนรอบข้างที่มีอิทธิพลต่อเรื่องนี้' },
          { title: 'หวัง / กังวล', desc: 'สิ่งที่ใจปรารถนาหรือหวั่นใจอยู่' },
          { title: 'บทสรุป', desc: 'ผลลัพธ์ปลายทางโดยรวมทั้งหมด' },
        ],
      },
    ],
    11: [
      {
        id: 'house11',
        label: '10 เรือน + สรุป',
        positions: [
          { title: 'ตนุ', desc: 'ตัวตน สุขภาพ และสภาพจิตใจตอนนี้' },
          { title: 'กฎุมภะ', desc: 'การเงิน ทรัพย์สิน รายรับ-รายจ่าย' },
          { title: 'สหัชชะ', desc: 'เพื่อนฝูง การสื่อสาร การเดินทางใกล้' },
          { title: 'พันธุ', desc: 'บ้าน ครอบครัว ความมั่นคงพื้นฐาน' },
          { title: 'ปุตตะ', desc: 'สิ่งใหม่ โอกาสใหม่ โปรเจกต์ บุตรบริวาร' },
          { title: 'อริ', desc: 'อุปสรรค ปัญหา และบททดสอบที่ต้องฝ่าฟัน' },
          { title: 'ปัตนิ', desc: 'คู่ครอง ความรัก หุ้นส่วน คู่สัญญา' },
          { title: 'มรณะ', desc: 'การเปลี่ยนแปลง สิ่งที่ต้องจบหรือปล่อยวาง' },
          { title: 'ศุภะ', desc: 'ผู้ใหญ่เกื้อหนุน ความก้าวหน้า ชื่อเสียง' },
          { title: 'กัมมะ', desc: 'การงาน หน้าที่ ผลแห่งการกระทำ' },
          { title: 'สรุป', desc: 'ใจความสำคัญรวมทั้งหมดของรอบนี้', isSummary: true },
        ],
      },
    ],
    12: [
      {
        id: 'house12',
        label: '12 เรือนชะตา',
        positions: [
          { title: 'ตนุ', desc: 'ตัวตน สุขภาพ และสภาพจิตใจตอนนี้' },
          { title: 'กฎุมภะ', desc: 'การเงิน ทรัพย์สิน รายรับ-รายจ่าย' },
          { title: 'สหัชชะ', desc: 'เพื่อนฝูง การสื่อสาร การเดินทางใกล้' },
          { title: 'พันธุ', desc: 'บ้าน ครอบครัว ความมั่นคงพื้นฐาน' },
          { title: 'ปุตตะ', desc: 'สิ่งใหม่ โอกาสใหม่ โปรเจกต์ บุตรบริวาร' },
          { title: 'อริ', desc: 'อุปสรรค ปัญหา และบททดสอบที่ต้องฝ่าฟัน' },
          { title: 'ปัตนิ', desc: 'คู่ครอง ความรัก หุ้นส่วน คู่สัญญา' },
          { title: 'มรณะ', desc: 'การเปลี่ยนแปลง สิ่งที่ต้องจบหรือปล่อยวาง' },
          { title: 'ศุภะ', desc: 'ผู้ใหญ่เกื้อหนุน ความก้าวหน้า ชื่อเสียง' },
          { title: 'กัมมะ', desc: 'การงาน หน้าที่ ผลแห่งการกระทำ' },
          { title: 'ลาภะ', desc: 'โชคลาภ ผลตอบแทน และมิตรเกื้อหนุน' },
          { title: 'วินาศ', desc: 'เรื่องลับหลัง จุดที่ควรระวังอย่างเงียบๆ' },
        ],
      },
    ],
  };

  const state = {
    view: 'setup', // 'setup' | 'grid' | 'stack' | 'free' | 'table'
    drawStyle: 'stack', // 'stack' = กองเดียวจับใบบนสุด (ค่ามาตรฐาน), 'grid' = กางทั้งสำรับ 9x12
    readingMode: 'guided', // 'guided' = มีผังกำกับ, 'free' = อ่านอิสระ
    spreadVariantByCount: { 3: 'dhamma', 5: 'deep', 7: 'seven_dim' },
    favModes: ['1', '3', '5', 'custom', 'free'], // โหมดที่ใช้บ่อยบนหน้าแรก (สูงสุด 5 โหมด รวมกำหนดเองและจับไปเรื่อย)
    customCount: 9, // โหมดกำหนดจำนวนเอง (1-108 ใบ)
    modeId: '3',
    availableCardIds: [],
    allowReversed: Boolean(config.DEFAULT_ALLOW_REVERSED),
    showOrderBadge: Boolean(config.DEFAULT_SHOW_ORDER_BADGE),
    liteMode: false,
    theme: 'dark',
    deck: [],
    gridSlots: [], // [{ card, picked }] สำหรับผัง 9x12
    drawn: [],
    freeCurrentIdx: -1,
    lightboxIndex: -1,
    zoomScale: 1,
    panX: 0,
    panY: 0,
  };

  const els = {};

  function getActiveHomeModes() {
    const favs = PRESET_MODES.filter((m) => state.favModes.includes(m.id));
    const list = [...favs];
    if (state.favModes.includes('custom')) {
      list.push({
        id: 'custom',
        label: `กำหนดเอง (${state.customCount} ใบ)`,
        count: state.customCount,
      });
    }
    if (state.favModes.includes('free')) {
      list.push({ id: 'free', label: 'จับไปเรื่อย', count: null });
    }
    if (list.length === 0) {
      list.push(PRESET_MODES[1]); // กันพลาดอย่างน้อย 1 โหมด (3 ใบ)
    }
    return list;
  }

  function getSelectedMode() {
    const list = getActiveHomeModes();
    return list.find((m) => m.id === state.modeId) || list[0];
  }

  function getFreeDrawMax() {
    const cap = Number(config.FREE_DRAW_MAX) || 36;
    const totalPool = state.deck.length + state.drawn.length;
    return Math.min(cap, totalPool);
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
      renderCardBack(els.stackBackCanvas, config, 480, 720, state.theme);
    }
    if (els.freeBackCanvas) {
      renderCardBack(els.freeBackCanvas, config, 480, 720, state.theme);
    }
    if (els.tableGrid) {
      els.tableGrid.querySelectorAll('.card-back .card-canvas').forEach((canvas) => {
        renderCardBack(canvas, config, 320, 480, state.theme);
      });
    }
  }

  function syncIosStatusBarTheme(bgColor, theme) {
    document.documentElement.style.backgroundColor = bgColor;
    document.documentElement.style.colorScheme = theme;
    if (document.body) {
      document.body.style.backgroundColor = bgColor;
    }

    // บังคับ iOS Safari / PWA วาดสีแถบนาฬิกาด้านบนใหม่ทันทีโดยการถอดและสร้าง <meta name="theme-color"> ใหม่
    document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
    const freshMeta = document.createElement('meta');
    freshMeta.name = 'theme-color';
    freshMeta.content = bgColor;
    document.head.appendChild(freshMeta);

    // ทริกเกอร์ซ้ำในเฟรมถัดไปสำหรับ iOS PWA standalone บางรุ่นที่จับการเปลี่ยน meta ช้าไป 1 เฟรม
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        freshMeta.setAttribute('content', bgColor);
      });
    }
  }

  function setTheme(theme) {
    state.theme = theme;
    const bgColor = theme === 'dark' ? '#081326' : '#f6f0e3';
    document.documentElement.setAttribute('data-theme', theme);
    els.themeBtn.textContent = theme === 'dark' ? 'โหมดสว่าง' : 'โหมดมืด';
    syncIosStatusBarTheme(bgColor, theme);
    rerenderVisibleCardBacks();
    try {
      localStorage.setItem('tarot108_theme', theme);
    } catch (_) {}
  }

  function renderModeSelector() {
    const activeModes = getActiveHomeModes();
    if (!activeModes.some((m) => m.id === state.modeId)) {
      state.modeId = activeModes[0].id;
    }
    els.modeGrid.innerHTML = '';
    activeModes.forEach((m) => {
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
      els.startBtn.textContent = 'เริ่มโหมดจับไปเรื่อย';
    } else if (state.drawStyle === 'grid') {
      els.startBtn.textContent = `กางไพ่ทั้งสำรับ (เลือก ${mode.count} ใบ)`;
    } else {
      els.startBtn.textContent = `เริ่มจับไพ่ (${mode.count} ใบ)`;
    }
  }

  function setDrawStyle(style) {
    state.drawStyle = style === 'grid' ? 'grid' : 'stack';
    if (els.styleGridBtn) els.styleGridBtn.classList.toggle('active', state.drawStyle === 'grid');
    if (els.styleStackBtn) els.styleStackBtn.classList.toggle('active', state.drawStyle === 'stack');
    updateStartButtonLabel();
    try {
      localStorage.setItem('tarot108_draw_style', state.drawStyle);
    } catch (_) {}
  }

  function switchView(nextView) {
    state.view = nextView;
    document.documentElement.setAttribute('data-view', nextView);
    document.body.style.overflow = '';
    els.setupView.hidden = nextView !== 'setup';
    els.gridPickView.hidden = nextView !== 'grid';
    els.stackView.hidden = nextView !== 'stack';
    els.freeView.hidden = nextView !== 'free';
    els.tableView.hidden = nextView !== 'table';
    window.scrollTo(0, 0);
  }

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
    state.freeCurrentIdx = -1;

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
    state.freeCurrentIdx = -1;

    const mode = getSelectedMode();
    if (mode.count === null) {
      renderFreeView();
      switchView('free');
    } else if (state.drawStyle === 'grid') {
      initGridPickSession();
      switchView('grid');
    } else {
      renderStackView();
      switchView('stack');
    }
  }

  /* ===================== 9x12 FULL-SCREEN SPREAD DECK GRID ===================== */
  function initGridPickSession() {
    state.gridSlots = state.deck.map((card) => ({ card, picked: false }));
    renderGridPickView();
  }

  function updateGridPickStatus() {
    const mode = getSelectedMode();
    const target = Math.min(mode.count, state.gridSlots.length);
    const remaining = state.gridSlots.filter((s) => !s.picked).length;
    els.gridPickProgress.textContent = `เลือกแล้ว ${state.drawn.length} / ${target} ใบ`;
    els.gridPickHint.textContent =
      state.drawn.length < target
        ? `เลือกอีก ${target - state.drawn.length} ใบ (เหลือ ${remaining} ใบ)`
        : 'เลือกครบแล้ว กำลังเปิดโต๊ะไพ่...';
    els.gridShuffleBtn.disabled = remaining < 2 || state.drawn.length >= target;
  }

  function renderGridPickView() {
    const mode = getSelectedMode();
    const target = Math.min(mode.count, state.gridSlots.length);
    updateGridPickStatus();

    els.spreadDeckGrid.innerHTML = '';
    const frag = document.createDocumentFragment();

    state.gridSlots.forEach((slotObj, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `grid-card${slotObj.picked ? ' is-picked' : ''}`;
      btn.dataset.slot = String(idx);
      btn.style.setProperty('--shuf-delay', String((idx % 9) * 14 + Math.floor(idx / 9) * 8));
      btn.style.setProperty('--shuf-rot', `${idx % 2 === 0 ? 7 : -7}deg`);
      btn.setAttribute('aria-label', `ไพ่ตำแหน่งที่ ${idx + 1}`);

      btn.addEventListener('click', () => {
        if (slotObj.picked || btn.classList.contains('is-picking')) return;
        if (state.drawn.length >= target) return;

        // ล็อกทันทีไม่ให้กดซ้ำ และเรืองแสงสีทองก่อนจางหายไป
        slotObj.picked = true;
        btn.classList.add('is-picking');

        const card = slotObj.card;
        card.drawnOrder = state.drawn.length + 1;
        card.revealed = false;
        state.drawn.push(card);
        preloadCardFront(card, config);

        updateGridPickStatus();

        setTimeout(() => {
          btn.classList.remove('is-picking');
          btn.classList.add('is-picked');
        }, 320);

        if (state.drawn.length >= target) {
          setTimeout(() => {
            renderTableView();
            switchView('table');
          }, 420);
        }
      });

      frag.appendChild(btn);
    });

    els.spreadDeckGrid.appendChild(frag);
  }

  function handleGridShuffle() {
    const mode = getSelectedMode();
    const target = Math.min(mode.count, state.gridSlots.length);
    if (state.drawn.length >= target) return;

    const unpickedIndices = [];
    const unpickedCards = [];
    state.gridSlots.forEach((s, idx) => {
      if (!s.picked) {
        unpickedIndices.push(idx);
        unpickedCards.push(s.card);
      }
    });

    if (unpickedCards.length < 2) return;

    const reshuffled = reshuffleRemaining(unpickedCards, state.allowReversed);
    unpickedIndices.forEach((slotIdx, i) => {
      state.gridSlots[slotIdx].card = reshuffled[i];
    });

    els.spreadDeckGrid.classList.remove('shuffling');
    void els.spreadDeckGrid.offsetWidth;
    els.spreadDeckGrid.classList.add('shuffling');
    showToast(`สับไพ่ที่เหลือแล้ว (${unpickedCards.length} ใบ)`);
  }

  function drawNextCardFromDeck(autoReveal = false) {
    if (state.deck.length === 0) return null;
    const card = state.deck.shift();
    card.drawnOrder = state.drawn.length + 1;
    card.revealed = Boolean(autoReveal);
    state.drawn.push(card);
    preloadCardFront(card, config);
    return card;
  }

  /* ===================== SINGLE STACK VIEW (โหมด 1–12 ใบ: แตะที่ไพ่เพื่อจั่วใบบนสุด) ===================== */
  function renderStackView() {
    const mode = getSelectedMode();
    const totalPool = state.deck.length + state.drawn.length;
    const target = Math.min(mode.count, totalPool);

    renderCardBack(els.stackBackCanvas, config, 480, 720, state.theme);

    els.stackProgress.textContent = `จั่วแล้ว ${state.drawn.length} / ${target} ใบ`;
    els.stackHint.textContent =
      state.drawn.length < target
        ? `แตะที่ไพ่เพื่อจั่วใบบนสุด (อีก ${target - state.drawn.length} ใบ)`
        : 'จั่วครบแล้ว กำลังวางไพ่ลงโต๊ะ...';

    els.stackRemaining.textContent = `เหลือไพ่ในกอง ${state.deck.length} ใบ`;
    const canDraw = state.deck.length > 0 && state.drawn.length < target;
    els.stackDeckBtn.disabled = !canDraw;
    els.stackShuffleBtn.disabled = state.deck.length < 2;
  }

  function handleStackDrawTop() {
    const mode = getSelectedMode();
    const target = Math.min(mode.count, state.deck.length + state.drawn.length);

    if (state.deck.length === 0 || state.drawn.length >= target) return;

    const card = drawNextCardFromDeck(false);
    if (!card) return;

    els.stackDeckBtn.classList.remove('dealing');
    void els.stackDeckBtn.offsetWidth;
    els.stackDeckBtn.classList.add('dealing');

    renderStackView();

    if (state.drawn.length >= target) {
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

  /* ===================== FREE DRAW VIEW (จับไปเรื่อย: จับแล้วหงายทันที + หน้าสรุป) ===================== */
  function renderFreeView() {
    const maxAllowed = getFreeDrawMax();
    const drawnCount = state.drawn.length;
    const canDrawMore = drawnCount < maxAllowed && state.deck.length > 0;

    renderCardBack(els.freeBackCanvas, config, 480, 720, state.theme);

    if (drawnCount === 0 || state.freeCurrentIdx < 0) {
      // ยังไม่จับใบแรก: แสดงไพ่คว่ำเต็มจอ
      els.freeCardSlot.classList.remove('is-flipped');
      els.freeProgress.textContent = `พร้อมจับไพ่ (สูงสุด ${maxAllowed} ใบ)`;
      els.freeHint.textContent = 'แตะที่ไพ่หรือกดปุ่มด้านล่างเพื่อเปิดใบแรก';
      els.freePager.hidden = true;
      els.freeViewDrawBtn.textContent = 'จับไพ่ใบแรก';
      els.freeViewDrawBtn.disabled = !canDrawMore;
      els.freeSummaryBtn.hidden = true;
      els.freeViewShuffleBtn.disabled = state.deck.length < 2;
      return;
    }

    const currentCard = state.drawn[state.freeCurrentIdx];
    renderCardFront(els.freeFrontCanvas, currentCard, config, 720, 1080);
    els.freeCardSlot.classList.add('is-flipped');

    const revText = currentCard.reversed ? ' • กลับหัว' : '';
    els.freeProgress.textContent = `ใบที่ #${currentCard.drawnOrder}${revText} (จับแล้ว ${drawnCount} / ${maxAllowed})`;
    els.freeHint.textContent = 'แตะที่ภาพเพื่อขยายเต็มจอ หรือกด "สุ่มเพิ่ม" ด้านล่าง';

    if (drawnCount > 1) {
      els.freePager.hidden = false;
      els.freePagerLabel.textContent = `#${state.freeCurrentIdx + 1} / ${drawnCount}`;
      els.freePrevBtn.disabled = state.freeCurrentIdx <= 0;
      els.freeNextBtn.disabled = state.freeCurrentIdx >= drawnCount - 1;
    } else {
      els.freePager.hidden = true;
    }

    els.freeViewDrawBtn.disabled = !canDrawMore;
    els.freeViewDrawBtn.textContent = canDrawMore ? 'สุ่มเพิ่ม (+1)' : `ครบ ${maxAllowed} ใบแล้ว`;
    els.freeSummaryBtn.hidden = false;
    els.freeSummaryBtn.textContent = `สรุป (${drawnCount})`;
    els.freeViewShuffleBtn.disabled = state.deck.length < 2 || !canDrawMore;
  }

  function handleFreeDrawNext() {
    const maxAllowed = getFreeDrawMax();
    if (state.drawn.length >= maxAllowed || state.deck.length === 0) {
      showToast(`จับครบจำนวนสูงสุด ${maxAllowed} ใบแล้ว`);
      return;
    }

    const wasEmpty = state.drawn.length === 0;
    const card = drawNextCardFromDeck(true);
    if (!card) return;

    state.freeCurrentIdx = state.drawn.length - 1;

    if (wasEmpty) {
      // ใบแรก: วาดหน้าไพ่แล้วพลิก 3D จากคว่ำเป็นหงายทันที
      renderCardFront(els.freeFrontCanvas, card, config, 720, 1080).then(() => {
        renderFreeView();
      });
    } else {
      // ใบถัดไป: แสดงจังหวะเปลี่ยนใบแล้วหงายภาพใหม่ทันที
      els.freeCardSlot.classList.remove('swap-pulse');
      void els.freeCardSlot.offsetWidth;
      els.freeCardSlot.classList.add('swap-pulse');
      renderFreeView();
    }
  }

  function handleFreeShuffle() {
    if (state.deck.length < 2) return;
    state.deck = reshuffleRemaining(state.deck, state.allowReversed);
    els.freeCardSlot.classList.remove('shuffling');
    void els.freeCardSlot.offsetWidth;
    els.freeCardSlot.classList.add('shuffling');
    showToast(`สับกองที่เหลือแล้ว (${state.deck.length} ใบ)`);
  }

  /* ===================== TABLE VIEW (โต๊ะไพ่ / หน้าสรุป) ===================== */
  function getSpreadClass() {
    const mode = getSelectedMode();
    if (mode.count === null) return 'spread-free';
    if ([1, 3, 5, 7, 10, 11, 12].includes(mode.count)) return `spread-${mode.count}`;
    return 'spread-free';
  }

  function getActiveSpreadVariant() {
    const mode = getSelectedMode();
    if (!mode || mode.count === null) return null;
    const variants = SPREAD_VARIANTS[mode.count];
    if (!variants || variants.length === 0) return null;
    const savedId = state.spreadVariantByCount[mode.count];
    return variants.find((v) => v.id === savedId) || variants[0];
  }

  function getCardPositionInfo(index) {
    if (state.readingMode !== 'guided') return null;
    const variant = getActiveSpreadVariant();
    if (!variant || !variant.positions[index]) return null;
    return variant.positions[index];
  }

  function renderSpreadVariantBar() {
    if (!els.spreadVariantBar) return;
    const mode = getSelectedMode();
    const variants = mode && mode.count !== null ? SPREAD_VARIANTS[mode.count] : null;
    if (state.readingMode !== 'guided' || !variants || variants.length <= 1) {
      els.spreadVariantBar.hidden = true;
      els.spreadVariantBar.innerHTML = '';
      return;
    }

    const active = getActiveSpreadVariant();
    els.spreadVariantBar.hidden = false;
    els.spreadVariantBar.innerHTML = '';

    variants.forEach((v) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `variant-pill${active && active.id === v.id ? ' active' : ''}`;
      btn.textContent = v.label;
      btn.addEventListener('click', () => {
        if (state.spreadVariantByCount[mode.count] === v.id) return;
        state.spreadVariantByCount[mode.count] = v.id;
        try {
          localStorage.setItem('tarot108_spread_variants', JSON.stringify(state.spreadVariantByCount));
        } catch (_) {}
        renderSpreadVariantBar();
        updateTablePositionLabelsInPlace();
      });
      els.spreadVariantBar.appendChild(btn);
    });
  }

  function updateTablePositionLabelsInPlace() {
    const slots = els.tableGrid.querySelectorAll('.card-slot');
    slots.forEach((slot) => {
      const idx = parseInt(slot.dataset.index || '-1', 10);
      if (idx < 0) return;
      const posInfo = getCardPositionInfo(idx);
      const titleEl = slot.querySelector('.card-pos-title');
      const descEl = slot.querySelector('.card-pos-desc');
      if (posInfo && titleEl) {
        titleEl.textContent = posInfo.title;
        if (descEl) descEl.textContent = posInfo.desc || '';
      }
    });
  }

  function setReadingMode(mode) {
    state.readingMode = mode === 'free' ? 'free' : 'guided';
    if (els.readingGuidedBtn) els.readingGuidedBtn.classList.toggle('active', state.readingMode === 'guided');
    if (els.readingFreeBtn) els.readingFreeBtn.classList.toggle('active', state.readingMode === 'free');
    try {
      localStorage.setItem('tarot108_reading_mode', state.readingMode);
    } catch (_) {}
    if (state.view === 'table') {
      renderTableView();
    }
  }

  function renderTableView() {
    const mode = getSelectedMode();
    const isFree = mode.count === null;

    els.tableTitle.textContent = isFree
      ? `สรุปไพ่ที่จับไป (${state.drawn.length} ใบ)`
      : `โหมด ${mode.label}`;

    const canDrawMoreFree = isFree && state.drawn.length < getFreeDrawMax() && state.deck.length > 0;
    els.backToFreeBtn.hidden = !isFree;
    els.backToFreeBtn.textContent = canDrawMoreFree ? '← กลับไปสุ่มเพิ่ม' : '← กลับดูทีละใบ';

    const allRevealed = state.drawn.length > 0 && state.drawn.every((c) => c.revealed);
    els.flipAllBtn.hidden = isFree;
    els.flipAllBtn.textContent = allRevealed ? 'เปิดครบทุกใบแล้ว' : 'เปิดทั้งหมด';
    els.flipAllBtn.disabled = allRevealed;

    renderSpreadVariantBar();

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
    if (!card.revealed) {
      renderCardBack(backCanvas, config, 240, 360, state.theme);
    }
    const backShield = document.createElement('div');
    backShield.className = 'card-shield';
    backFace.appendChild(backCanvas);
    backFace.appendChild(backShield);

    const frontFace = document.createElement('div');
    frontFace.className = 'card-face card-front';
    const frontCanvas = document.createElement('canvas');
    frontCanvas.className = 'card-canvas';
    if (card.revealed) {
      renderCardFront(frontCanvas, card, config, 360, 540);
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

    const posInfo = getCardPositionInfo(index);
    if (posInfo) {
      if (posInfo.isSummary) slot.classList.add('is-summary-slot');
      const posBox = document.createElement('div');
      posBox.className = 'card-pos-box';

      const posTitle = document.createElement('div');
      posTitle.className = 'card-pos-title';
      posTitle.textContent = posInfo.title;
      posBox.appendChild(posTitle);

      if (posInfo.desc) {
        const posDesc = document.createElement('div');
        posDesc.className = 'card-pos-desc';
        posDesc.textContent = posInfo.desc;
        posBox.appendChild(posDesc);
      }

      slot.appendChild(posBox);
    }

    slot.appendChild(meta);

    slot.addEventListener('click', () => {
      if (!card.revealed) {
        card.revealed = true;
        renderCardFront(frontCanvas, card, config, 360, 540);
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
          setTimeout(() => {
            if (frontCanvas) {
              renderCardFront(frontCanvas, card, config, 360, 540);
            }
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
          }, idx * 85);
        }
      }
    });

    if (flippedAny) {
      els.flipAllBtn.textContent = 'เปิดครบทุกใบแล้ว';
      els.flipAllBtn.disabled = true;
    }
  }

  /* ===================== SETTINGS MODAL (Draft + Save / Discard on Close) ===================== */
  let settingsDraft = null;

  function syncSettingsModalUI(draft) {
    if (!draft) return;
    if (els.styleGridBtn) els.styleGridBtn.classList.toggle('active', draft.drawStyle === 'grid');
    if (els.styleStackBtn) els.styleStackBtn.classList.toggle('active', draft.drawStyle === 'stack');
    if (els.readingGuidedBtn) els.readingGuidedBtn.classList.toggle('active', draft.readingMode === 'guided');
    if (els.readingFreeBtn) els.readingFreeBtn.classList.toggle('active', draft.readingMode === 'free');
    if (els.favModesChecks) {
      const inputs = Array.from(els.favModesChecks.querySelectorAll('input[type="checkbox"]'));
      inputs.forEach((cb) => {
        cb.checked = draft.favModes.includes(cb.value);
      });
    }
    if (els.customCountInput) els.customCountInput.value = String(draft.customCount);
    if (els.customCountRow) els.customCountRow.hidden = !draft.favModes.includes('custom');
    if (els.reversedToggle) els.reversedToggle.checked = Boolean(draft.allowReversed);
    if (els.orderToggle) els.orderToggle.checked = Boolean(draft.showOrderBadge);
    if (els.liteModeToggle) els.liteModeToggle.checked = Boolean(draft.liteMode);
  }

  function openSettings() {
    settingsDraft = {
      drawStyle: state.drawStyle,
      readingMode: state.readingMode,
      favModes: state.favModes.slice(),
      customCount: state.customCount,
      allowReversed: state.allowReversed,
      showOrderBadge: state.showOrderBadge,
      liteMode: state.liteMode,
    };
    syncSettingsModalUI(settingsDraft);
    els.settingsModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeSettings() {
    settingsDraft = null;
    els.settingsModal.hidden = true;
    document.body.style.overflow = '';
  }

  function openAboutModal() {
    if (!els.aboutModal) return;
    els.aboutModal.hidden = false;
  }

  function closeAboutModal() {
    if (!els.aboutModal) return;
    els.aboutModal.hidden = true;
  }

  function saveSettings() {
    if (!settingsDraft) {
      closeSettings();
      return;
    }

    const total = Number(config.TOTAL_CARDS) || 108;
    let customVal = parseInt(els.customCountInput ? els.customCountInput.value : String(settingsDraft.customCount), 10);
    if (Number.isNaN(customVal) || customVal < 1) customVal = 1;
    if (customVal > total) customVal = total;
    settingsDraft.customCount = customVal;

    const prevReversed = state.allowReversed;

    state.drawStyle = settingsDraft.drawStyle === 'grid' ? 'grid' : 'stack';
    state.readingMode = settingsDraft.readingMode === 'free' ? 'free' : 'guided';
    state.favModes = settingsDraft.favModes.slice();
    state.customCount = settingsDraft.customCount;
    state.allowReversed = Boolean(settingsDraft.allowReversed);
    state.showOrderBadge = Boolean(settingsDraft.showOrderBadge);
    state.liteMode = Boolean(settingsDraft.liteMode);

    document.documentElement.setAttribute('data-lite', state.liteMode ? 'true' : 'false');

    try {
      localStorage.setItem('tarot108_draw_style', state.drawStyle);
      localStorage.setItem('tarot108_reading_mode', state.readingMode);
      localStorage.setItem('tarot108_fav_modes', JSON.stringify(state.favModes));
      localStorage.setItem('tarot108_custom_count', String(state.customCount));
      localStorage.setItem('tarot108_reversed', state.allowReversed ? '1' : '0');
      localStorage.setItem('tarot108_order_badge', state.showOrderBadge ? '1' : '0');
      localStorage.setItem('tarot108_lite_mode', state.liteMode ? '1' : '0');
    } catch (_) {}

    renderModeSelector();
    updateStartButtonLabel();

    if (state.view === 'table') {
      renderTableView();
    } else if (state.view === 'setup' && prevReversed !== state.allowReversed) {
      triggerShuffleDeck(false);
    }

    closeSettings();
    showToast('บันทึกการตั้งค่าเรียบร้อยแล้ว');
  }

  /* ===================== LIGHTBOX (ขยายดูภาพเต็มจอ + ซูม 2 นิ้วเฉพาะภาพ) ===================== */
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 3.5;

  function clampPan(scale, x, y) {
    if (scale <= 1.01) return { x: 0, y: 0 };
    const rect = els.lightboxCanvasWrap.getBoundingClientRect();
    const baseW = rect.width / Math.max(state.zoomScale, 1);
    const baseH = rect.height / Math.max(state.zoomScale, 1);
    const maxX = Math.max(0, (baseW * (scale - 1)) / 2 + 24);
    const maxY = Math.max(0, (baseH * (scale - 1)) / 2 + 24);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }

  function applyLightboxTransform(animate = false) {
    const clamped = clampPan(state.zoomScale, state.panX, state.panY);
    state.panX = clamped.x;
    state.panY = clamped.y;

    els.lightboxCanvasWrap.style.transition = animate ? 'transform 0.2s ease-out' : 'none';
    els.lightboxCanvasWrap.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoomScale})`;
    const isZoomed = state.zoomScale > 1.05;
    els.lightboxCanvasWrap.classList.toggle('is-zoomed', isZoomed);
    els.lightboxZoomBtn.textContent = isZoomed
      ? `ย่อขนาดปกติ (${state.zoomScale.toFixed(1)}x)`
      : 'ขยายดูรายละเอียด';
  }

  function resetLightboxZoom(animate = false) {
    state.zoomScale = 1;
    state.panX = 0;
    state.panY = 0;
    applyLightboxTransform(animate);
  }

  function toggleLightboxZoom() {
    if (state.zoomScale > 1.05) {
      resetLightboxZoom(true);
    } else {
      state.zoomScale = 2.2;
      state.panX = 0;
      state.panY = 0;
      applyLightboxTransform(true);
    }
  }

  function openLightbox(index) {
    state.lightboxIndex = index;
    els.lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    resetLightboxZoom(false);
    renderLightboxCard();
  }

  function closeLightbox() {
    els.lightbox.hidden = true;
    state.lightboxIndex = -1;
    resetLightboxZoom(false);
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

    const posInfo = getCardPositionInfo(state.lightboxIndex);
    const posText = posInfo ? ` • ${posInfo.title}` : '';
    const revText = card.reversed ? ' • กลับหัว' : '';
    els.lightboxTitle.textContent = `ลำดับที่ #${card.drawnOrder}${posText}${revText}`;

    if (els.lightboxDesc) {
      if (posInfo && posInfo.desc) {
        els.lightboxDesc.textContent = posInfo.desc;
        els.lightboxDesc.hidden = false;
      } else {
        els.lightboxDesc.textContent = '';
        els.lightboxDesc.hidden = true;
      }
    }

    const revealedCount = state.drawn.filter((c) => c.revealed).length;
    els.lightboxPrev.hidden = revealedCount <= 1;
    els.lightboxNext.hidden = revealedCount <= 1;

    renderCardFront(els.lightboxCanvas, card, config, 800, 1200);
  }

  function lockAppViewportZoom() {
    // บล็อกการถ่างนิ้วซูมทั้งหน้าเว็บของ iOS Safari (ไม่ใช้ touchmove แบบ non-passive บน document เพื่อให้ Chrome Android เลื่อนลื่น 60fps)
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(
        evt,
        (e) => {
          e.preventDefault();
        },
        { passive: false }
      );
    });
  }

  function bindEvents() {
    els.themeBtn.addEventListener('click', () => {
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    els.settingsBtn.addEventListener('click', openSettings);
    els.settingsCloseBtn.addEventListener('click', closeSettings);
    if (els.settingsCancelBtn) els.settingsCancelBtn.addEventListener('click', closeSettings);
    if (els.settingsSaveBtn) els.settingsSaveBtn.addEventListener('click', saveSettings);
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) closeSettings();
    });

    if (els.openAboutBtn) els.openAboutBtn.addEventListener('click', openAboutModal);
    if (els.aboutCloseBtn) els.aboutCloseBtn.addEventListener('click', closeAboutModal);
    if (els.aboutDoneBtn) els.aboutDoneBtn.addEventListener('click', closeAboutModal);
    if (els.aboutModal) {
      els.aboutModal.addEventListener('click', (e) => {
        if (e.target === els.aboutModal) closeAboutModal();
      });
    }

    // ตั้งค่ารูปแบบการจับไพ่ (แก้เฉพาะใน draft จนกว่าจะกดบันทึก)
    if (els.styleGridBtn) {
      els.styleGridBtn.addEventListener('click', () => {
        if (!settingsDraft) return;
        settingsDraft.drawStyle = 'grid';
        syncSettingsModalUI(settingsDraft);
      });
    }
    if (els.styleStackBtn) {
      els.styleStackBtn.addEventListener('click', () => {
        if (!settingsDraft) return;
        settingsDraft.drawStyle = 'stack';
        syncSettingsModalUI(settingsDraft);
      });
    }

    // ตั้งค่ารูปแบบการอ่านไพ่ (มีผังกำกับ / อ่านอิสระ)
    if (els.readingGuidedBtn) {
      els.readingGuidedBtn.addEventListener('click', () => {
        if (!settingsDraft) return;
        settingsDraft.readingMode = 'guided';
        syncSettingsModalUI(settingsDraft);
      });
    }
    if (els.readingFreeBtn) {
      els.readingFreeBtn.addEventListener('click', () => {
        if (!settingsDraft) return;
        settingsDraft.readingMode = 'free';
        syncSettingsModalUI(settingsDraft);
      });
    }

    // ตั้งค่า Checkbox เลือกโหมดที่ใช้บ่อย สูงสุด 6 โหมด รวมกำหนดเองและจับไปเรื่อย (แก้เฉพาะใน draft)
    if (els.favModesChecks) {
      const inputs = Array.from(els.favModesChecks.querySelectorAll('input[type="checkbox"]'));
      inputs.forEach((cb) => {
        cb.addEventListener('change', () => {
          if (!settingsDraft) return;
          const checked = inputs.filter((i) => i.checked).map((i) => i.value);
          if (checked.length > 6) {
            cb.checked = false;
            showToast('เลือกได้สูงสุด 6 โหมด กรุณายกเลิกโหมดเดิมก่อน');
            return;
          }
          if (checked.length === 0) {
            cb.checked = true;
            showToast('ต้องเลือกอย่างน้อย 1 โหมด');
            return;
          }
          settingsDraft.favModes = checked;
          if (els.customCountRow) {
            els.customCountRow.hidden = !checked.includes('custom');
          }
        });
      });
    }

    // ตั้งค่าโหมดกำหนดจำนวนเอง (1-108 ใบ — แก้เฉพาะใน draft)
    if (els.customCountInput) {
      els.customCountInput.addEventListener('change', () => {
        if (!settingsDraft) return;
        const total = Number(config.TOTAL_CARDS) || 108;
        let val = parseInt(els.customCountInput.value, 10);
        if (Number.isNaN(val) || val < 1) val = 1;
        if (val > total) val = total;
        settingsDraft.customCount = val;
        els.customCountInput.value = String(val);
      });
    }

    // 9x12 Grid Pick View actions
    if (els.gridBackBtn) {
      els.gridBackBtn.addEventListener('click', () => {
        triggerShuffleDeck(false);
        switchView('setup');
      });
    }
    if (els.gridShuffleBtn) {
      els.gridShuffleBtn.addEventListener('click', handleGridShuffle);
    }

    els.reversedToggle.addEventListener('change', (e) => {
      if (!settingsDraft) return;
      settingsDraft.allowReversed = e.target.checked;
    });

    els.orderToggle.addEventListener('change', (e) => {
      if (!settingsDraft) return;
      settingsDraft.showOrderBadge = e.target.checked;
    });

    if (els.liteModeToggle) {
      els.liteModeToggle.addEventListener('change', (e) => {
        if (!settingsDraft) return;
        settingsDraft.liteMode = e.target.checked;
      });
    }

    els.shuffleBtn.addEventListener('click', () => triggerShuffleDeck(true));
    els.startBtn.addEventListener('click', startSession);

    // Fixed Stack View actions
    els.stackBackBtn.addEventListener('click', () => {
      triggerShuffleDeck(false);
      switchView('setup');
    });
    els.stackDeckBtn.addEventListener('click', handleStackDrawTop);
    els.stackShuffleBtn.addEventListener('click', handleStackShuffle);

    // Free Draw View actions
    els.freeBackBtn.addEventListener('click', () => {
      triggerShuffleDeck(false);
      switchView('setup');
    });
    els.freeViewShuffleBtn.addEventListener('click', handleFreeShuffle);
    els.freeViewDrawBtn.addEventListener('click', handleFreeDrawNext);
    els.freeSummaryBtn.addEventListener('click', () => {
      renderTableView();
      switchView('table');
    });
    els.freeCardSlot.addEventListener('click', () => {
      if (state.drawn.length === 0 || state.freeCurrentIdx < 0) {
        handleFreeDrawNext();
      } else {
        openLightbox(state.freeCurrentIdx);
      }
    });
    els.freePrevBtn.addEventListener('click', () => {
      if (state.freeCurrentIdx > 0) {
        state.freeCurrentIdx -= 1;
        renderFreeView();
      }
    });
    els.freeNextBtn.addEventListener('click', () => {
      if (state.freeCurrentIdx < state.drawn.length - 1) {
        state.freeCurrentIdx += 1;
        renderFreeView();
      }
    });

    // Table View actions
    els.backToFreeBtn.addEventListener('click', () => {
      renderFreeView();
      switchView('free');
    });
    els.flipAllBtn.addEventListener('click', flipAllCards);
    els.restartBtn.addEventListener('click', () => {
      triggerShuffleDeck(false);
      switchView('setup');
    });

    // Lightbox events (ซูม 2 นิ้วเฉพาะภาพ + ลากเลื่อนดูรายละเอียด + ปัดเปลี่ยนใบ)
    els.lightboxClose.addEventListener('click', closeLightbox);
    els.lightbox.addEventListener('click', (e) => {
      if (e.target === els.lightbox) closeLightbox();
    });
    els.lightboxPrev.addEventListener('click', () => {
      state.lightboxIndex = findNextRevealedIndex(state.lightboxIndex, -1);
      resetLightboxZoom(false);
      renderLightboxCard();
    });
    els.lightboxNext.addEventListener('click', () => {
      state.lightboxIndex = findNextRevealedIndex(state.lightboxIndex, 1);
      resetLightboxZoom(false);
      renderLightboxCard();
    });
    els.lightboxZoomBtn.addEventListener('click', toggleLightboxZoom);

    // ดับเบิลคลิกบนคอมพิวเตอร์เพื่อซูมเข้า/ออก
    els.lightboxCanvasWrap.addEventListener('dblclick', (e) => {
      e.preventDefault();
      toggleLightboxZoom();
    });

    // จัดการ Touch: 2 นิ้วถ่างซูม (Pinch), 1 นิ้วลากตอนซูม (Pan), 1 นิ้วปัดซ้าย-ขวาเปลี่ยนใบตอนไม่ซูม, แตะ 2 ครั้งซูม
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let pinchStartMid = { x: 0, y: 0 };
    let pinchStartPan = { x: 0, y: 0 };
    let dragStart = null;
    let dragStartPan = { x: 0, y: 0 };
    let swipeStartX = 0;
    let isPinching = false;
    let lastTapTime = 0;

    function getTouchDist(t1, t2) {
      return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    }

    function getTouchMid(t1, t2) {
      return { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
    }

    els.lightboxStage.addEventListener(
      'touchstart',
      (e) => {
        if (e.target.closest('.lightbox-nav')) return;
        if (e.touches.length === 2) {
          isPinching = true;
          dragStart = null;
          pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
          pinchStartScale = state.zoomScale;
          pinchStartMid = getTouchMid(e.touches[0], e.touches[1]);
          pinchStartPan = { x: state.panX, y: state.panY };
          e.preventDefault();
        } else if (e.touches.length === 1) {
          isPinching = false;
          const now = Date.now();
          if (now - lastTapTime < 280) {
            lastTapTime = 0;
            toggleLightboxZoom();
            e.preventDefault();
            return;
          }
          lastTapTime = now;
          swipeStartX = e.touches[0].clientX;
          if (state.zoomScale > 1.05) {
            dragStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            dragStartPan = { x: state.panX, y: state.panY };
          } else {
            dragStart = null;
          }
        }
      },
      { passive: false }
    );

    els.lightboxStage.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 2 && isPinching && pinchStartDist > 0) {
          e.preventDefault();
          const dist = getTouchDist(e.touches[0], e.touches[1]);
          const mid = getTouchMid(e.touches[0], e.touches[1]);
          const nextScale = Math.max(
            MIN_ZOOM,
            Math.min(MAX_ZOOM, pinchStartScale * (dist / pinchStartDist))
          );
          state.zoomScale = nextScale;
          state.panX = pinchStartPan.x + (mid.x - pinchStartMid.x);
          state.panY = pinchStartPan.y + (mid.y - pinchStartMid.y);
          applyLightboxTransform(false);
        } else if (e.touches.length === 1 && dragStart && state.zoomScale > 1.05) {
          e.preventDefault();
          state.panX = dragStartPan.x + (e.touches[0].clientX - dragStart.x);
          state.panY = dragStartPan.y + (e.touches[0].clientY - dragStart.y);
          applyLightboxTransform(false);
        }
      },
      { passive: false }
    );

    els.lightboxStage.addEventListener(
      'touchend',
      (e) => {
        if (isPinching) {
          if (e.touches.length < 2) {
            isPinching = false;
            if (state.zoomScale < 1.08) {
              resetLightboxZoom(true);
            } else {
              applyLightboxTransform(true);
            }
          }
          return;
        }
        if (state.zoomScale <= 1.05 && e.changedTouches.length === 1) {
          const dx = e.changedTouches[0].clientX - swipeStartX;
          if (Math.abs(dx) > 52) {
            state.lightboxIndex = findNextRevealedIndex(state.lightboxIndex, dx < 0 ? 1 : -1);
            resetLightboxZoom(false);
            renderLightboxCard();
          }
        }
        dragStart = null;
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

  function detectPlatformOS() {
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }

  function init() {
    document.documentElement.setAttribute('data-os', detectPlatformOS());
    document.documentElement.setAttribute('data-view', 'setup');
    initProtection();
    lockAppViewportZoom();

    els.appTitle = document.getElementById('appTitle');
    els.appSubtitle = document.getElementById('appSubtitle');
    els.themeBtn = document.getElementById('themeBtn');
    els.settingsBtn = document.getElementById('settingsBtn');
    els.settingsModal = document.getElementById('settingsModal');
    els.settingsCloseBtn = document.getElementById('settingsCloseBtn');
    els.settingsCancelBtn = document.getElementById('settingsCancelBtn');
    els.settingsSaveBtn = document.getElementById('settingsSaveBtn');
    els.openAboutBtn = document.getElementById('openAboutBtn');
    els.aboutModal = document.getElementById('aboutModal');
    els.aboutCloseBtn = document.getElementById('aboutCloseBtn');
    els.aboutDoneBtn = document.getElementById('aboutDoneBtn');

    els.setupView = document.getElementById('setupView');
    els.gridPickView = document.getElementById('gridPickView');
    els.stackView = document.getElementById('stackView');
    els.freeView = document.getElementById('freeView');
    els.tableView = document.getElementById('tableView');

    els.styleGridBtn = document.getElementById('styleGridBtn');
    els.styleStackBtn = document.getElementById('styleStackBtn');
    els.favModesChecks = document.getElementById('favModesChecks');
    els.customCountRow = document.getElementById('customCountRow');
    els.customCountInput = document.getElementById('customCountInput');

    els.gridPickProgress = document.getElementById('gridPickProgress');
    els.gridPickHint = document.getElementById('gridPickHint');
    els.spreadDeckGrid = document.getElementById('spreadDeckGrid');
    els.gridBackBtn = document.getElementById('gridBackBtn');
    els.gridShuffleBtn = document.getElementById('gridShuffleBtn');

    els.setupDeckVisual = document.getElementById('setupDeckVisual');
    els.setupBackCanvas = document.getElementById('setupBackCanvas');
    els.deckReadyStatus = document.getElementById('deckReadyStatus');
    els.modeGrid = document.getElementById('modeGrid');
    els.reversedToggle = document.getElementById('reversedToggle');
    els.orderToggle = document.getElementById('orderToggle');
    els.readingGuidedBtn = document.getElementById('readingGuidedBtn');
    els.readingFreeBtn = document.getElementById('readingFreeBtn');
    els.spreadVariantBar = document.getElementById('spreadVariantBar');
    els.liteModeToggle = document.getElementById('liteModeToggle');
    els.shuffleBtn = document.getElementById('shuffleBtn');
    els.startBtn = document.getElementById('startBtn');

    els.stackBackBtn = document.getElementById('stackBackBtn');
    els.stackProgress = document.getElementById('stackProgress');
    els.stackHint = document.getElementById('stackHint');
    els.stackDeckBtn = document.getElementById('stackDeckBtn');
    els.stackBackCanvas = document.getElementById('stackBackCanvas');
    els.stackRemaining = document.getElementById('stackRemaining');
    els.stackShuffleBtn = document.getElementById('stackShuffleBtn');

    els.freeProgress = document.getElementById('freeProgress');
    els.freeHint = document.getElementById('freeHint');
    els.freeCardSlot = document.getElementById('freeCardSlot');
    els.freeBackCanvas = document.getElementById('freeBackCanvas');
    els.freeFrontCanvas = document.getElementById('freeFrontCanvas');
    els.freePager = document.getElementById('freePager');
    els.freePrevBtn = document.getElementById('freePrevBtn');
    els.freeNextBtn = document.getElementById('freeNextBtn');
    els.freePagerLabel = document.getElementById('freePagerLabel');
    els.freeBackBtn = document.getElementById('freeBackBtn');
    els.freeViewShuffleBtn = document.getElementById('freeViewShuffleBtn');
    els.freeViewDrawBtn = document.getElementById('freeViewDrawBtn');
    els.freeSummaryBtn = document.getElementById('freeSummaryBtn');

    els.tableTitle = document.getElementById('tableTitle');
    els.backToFreeBtn = document.getElementById('backToFreeBtn');
    els.flipAllBtn = document.getElementById('flipAllBtn');
    els.restartBtn = document.getElementById('restartBtn');
    els.tableGrid = document.getElementById('tableGrid');

    els.lightbox = document.getElementById('lightbox');
    els.lightboxTitle = document.getElementById('lightboxTitle');
    els.lightboxDesc = document.getElementById('lightboxDesc');
    els.lightboxClose = document.getElementById('lightboxClose');
    els.lightboxStage = document.getElementById('lightboxStage');
    els.lightboxCanvasWrap = document.getElementById('lightboxCanvasWrap');
    els.lightboxCanvas = document.getElementById('lightboxCanvas');
    els.lightboxPrev = document.getElementById('lightboxPrev');
    els.lightboxNext = document.getElementById('lightboxNext');
    els.lightboxZoomBtn = document.getElementById('lightboxZoomBtn');

    els.toast = document.getElementById('toast');

    els.appTitle.textContent = config.APP_TITLE || 'ญาณสาร';
    els.appSubtitle.textContent = config.APP_SUBTITLE || '';
    document.title = els.appTitle.textContent;

    let savedTheme = 'dark';
    try {
      savedTheme = localStorage.getItem('tarot108_theme') || 'dark';
      const rev = localStorage.getItem('tarot108_reversed');
      if (rev === '1' || rev === '0') state.allowReversed = rev === '1';
      const ord = localStorage.getItem('tarot108_order_badge');
      if (ord === '1' || ord === '0') state.showOrderBadge = ord === '1';

      const rMode = localStorage.getItem('tarot108_reading_mode');
      if (rMode === 'guided' || rMode === 'free') state.readingMode = rMode;

      const vRaw = localStorage.getItem('tarot108_spread_variants');
      if (vRaw) {
        const parsedV = JSON.parse(vRaw);
        if (parsedV && typeof parsedV === 'object') {
          state.spreadVariantByCount = Object.assign({}, state.spreadVariantByCount, parsedV);
        }
      }

      const lite = localStorage.getItem('tarot108_lite_mode');
      if (lite === '1' || lite === '0') state.liteMode = lite === '1';
      document.documentElement.setAttribute('data-lite', state.liteMode ? 'true' : 'false');

      const style = localStorage.getItem('tarot108_draw_style');
      if (style === 'grid' || style === 'stack') state.drawStyle = style;

      const favRaw = localStorage.getItem('tarot108_fav_modes');
      if (favRaw) {
        const parsed = JSON.parse(favRaw);
        if (Array.isArray(parsed) && parsed.length >= 1 && parsed.length <= 6) {
          state.favModes = parsed;
        }
      }

      const customRaw = parseInt(localStorage.getItem('tarot108_custom_count') || '', 10);
      if (Number.isInteger(customRaw) && customRaw >= 1 && customRaw <= 108) {
        state.customCount = customRaw;
      }
    } catch (_) {}

    setTheme(savedTheme);
    setDrawStyle(state.drawStyle);
    setReadingMode(state.readingMode);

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
