/**
 * ตัววาดภาพไพ่ลงบน <canvas> (แทนการใช้แท็ก <img> ตรงๆ)
 * - แคชภาพที่โหลดแล้วในหน่วยความจำ ไม่โหลดซ้ำ
 * - ถ้าไฟล์ภาพ 001.webp..108.webp ยังไม่ได้อัปโหลด จะวาดไพ่จำลองลายไทยให้โดยอัตโนมัติ
 * - รองรับการวาดลายน้ำโปร่งแสง (Watermark) และไพ่กลับหัว (Reversed)
 */
(function () {
  const imageCache = new Map();
  let cardIndexPromise = null;
  let liveGithubIndexPromise = null;

  function loadImage(url) {
    if (!url) return Promise.resolve(null);
    if (imageCache.has(url)) {
      return imageCache.get(url);
    }
    const promise = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    imageCache.set(url, promise);
    return promise;
  }

  /**
   * สแกนรายชื่อไฟล์จาก GitHub Contents API อัตโนมัติ (ใช้เป็นตัวสำรองเมื่อโฮสต์บน *.github.io
   * กรณีที่ cards-index.json ยังไม่ถูกสร้างหรือยังไม่อัปเดต)
   */
  async function fetchGithubCardsIndex() {
    try {
      const host = window.location.hostname || '';
      if (!host.endsWith('.github.io')) return {};
      const owner = host.replace(/\.github\.io$/i, '');
      const segs = (window.location.pathname || '').split('/').filter(Boolean);
      const repo = segs[0] || `${owner}.github.io`;
      const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/assets/cards`;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
      const res = await fetch(apiUrl, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return {};
      const items = await res.json();
      if (!Array.isArray(items)) return {};

      const pattern = /^(\d{1,3})(?:[\s._-].*)?\.(webp|png|jpe?g)$/i;
      const map = {};
      items.forEach((item) => {
        if (!item || item.type !== 'file' || !item.name) return;
        const lower = item.name.toLowerCase();
        if (lower.startsWith('back') || lower === 'cards-index.json') return;
        const m = item.name.match(pattern);
        if (!m) return;
        const num = Number(m[1]);
        if (num >= 1 && num <= 999) {
          const code = String(num).padStart(3, '0');
          if (!map[code] || item.name.length > map[code].length) {
            map[code] = item.name;
          }
        }
      });
      return map;
    } catch (_) {
      return {};
    }
  }

  /**
   * โหลดแผนที่ชื่อไฟล์จาก assets/cards/cards-index.json
   * และหากยังไม่ครบ 108 ใบ จะเช็กไฟล์ล่าสุดจาก GitHub API มารวมให้ด้วยอัตโนมัติ
   * (ทำให้รู้จักภาพที่อัปโหลดเพิ่มทันที แม้ GitHub Actions จะไม่ได้รัน)
   */
  function loadCardIndex(config) {
    if (!cardIndexPromise) {
      const dir = (config.CARDS_DIR || './assets/cards').replace(/\/+$/, '');
      const total = Number(config.TOTAL_CARDS) || 108;
      const indexUrl = `${dir}/cards-index.json?t=${Date.now()}`;
      cardIndexPromise = (async () => {
        let localMap = {};
        try {
          const res = await fetch(indexUrl, { cache: 'no-store' });
          if (res.ok) {
            const parsed = await res.json();
            if (parsed && typeof parsed === 'object') localMap = parsed;
          }
        } catch (_) {}

        if (Object.keys(localMap).length >= total) {
          return localMap;
        }

        const remoteMap = await fetchGithubCardsIndex();
        return { ...localMap, ...remoteMap };
      })();
    }
    return cardIndexPromise;
  }

  async function getAvailableCardIds(config) {
    const index = await loadCardIndex(config);
    return Object.keys(index || {})
      .map((k) => Number(k))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= (Number(config.TOTAL_CARDS) || 108))
      .sort((a, b) => a - b);
  }

  function getLiveGithubIndexOnce() {
    if (!liveGithubIndexPromise) {
      liveGithubIndexPromise = fetchGithubCardsIndex();
    }
    return liveGithubIndexPromise;
  }

  function buildCandidateUrls(dir, rawName) {
    const urls = [];
    if (typeof rawName === 'string' && rawName.trim()) {
      const clean = rawName.trim();
      urls.push(`${dir}/${encodeURIComponent(clean)}`);
      if (typeof clean.normalize === 'function') {
        const nfc = clean.normalize('NFC');
        const nfd = clean.normalize('NFD');
        if (nfc !== clean) urls.push(`${dir}/${encodeURIComponent(nfc)}`);
        if (nfd !== clean) urls.push(`${dir}/${encodeURIComponent(nfd)}`);
      }
      // รองรับชื่อไฟล์ที่มีเว้นวรรคก่อน .webp ที่ไม่ควรถูก trim ออก
      if (rawName !== clean) {
        urls.unshift(`${dir}/${encodeURIComponent(rawName)}`);
      }
    }
    return urls;
  }

  async function loadCardImageWithFallback(config, code) {
    const dir = (config.CARDS_DIR || './assets/cards').replace(/\/+$/, '');
    const ext = (config.IMAGE_EXT || 'webp').replace(/^\.+/, '');
    const index = await loadCardIndex(config);

    const candidates = [];
    if (index && typeof index[code] === 'string' && index[code]) {
      candidates.push(...buildCandidateUrls(dir, index[code]));
    }
    candidates.push(`${dir}/${code}.${ext}`);

    const seen = new Set();
    for (const url of candidates) {
      if (seen.has(url)) continue;
      seen.add(url);
      const img = await loadImage(url);
      if (img) return img;
    }

    // ระบบซ่อมตัวเองอัตโนมัติ: ถ้าชื่อใน cards-index.json โหลดไม่เจอ ให้เช็กชื่อไฟล์จริงจาก GitHub แล้วลองโหลดซ้ำ
    const liveMap = await getLiveGithubIndexOnce();
    if (liveMap && typeof liveMap[code] === 'string' && liveMap[code]) {
      if (index) index[code] = liveMap[code];
      const liveCandidates = buildCandidateUrls(dir, liveMap[code]);
      for (const url of liveCandidates) {
        if (seen.has(url)) continue;
        seen.add(url);
        const img = await loadImage(url);
        if (img) return img;
      }
    }

    return null;
  }

  const ASSET_VER = 'v5';

  function withAssetVer(url) {
    if (!url) return url;
    return url.includes('?') ? `${url}&${ASSET_VER}` : `${url}?${ASSET_VER}`;
  }

  function getBackImageUrl(config, theme) {
    if (theme === 'light') {
      return withAssetVer(config.BACK_IMAGE_LIGHT || './assets/cards/back-light.webp');
    }
    return withAssetVer(config.BACK_IMAGE || './assets/cards/back.webp');
  }

  async function getBackImage(config, theme = 'dark') {
    const primaryUrl = getBackImageUrl(config, theme);
    const img = await loadImage(primaryUrl);
    if (img) return img;
    const fallbackUrl = withAssetVer(config.BACK_IMAGE || './assets/cards/back.webp');
    if (primaryUrl !== fallbackUrl) {
      return loadImage(fallbackUrl);
    }
    return null;
  }

  function preloadBackImages(config) {
    loadImage(withAssetVer(config.BACK_IMAGE || './assets/cards/back.webp'));
    loadImage(withAssetVer(config.BACK_IMAGE_LIGHT || './assets/cards/back-light.webp'));
  }

  function drawCover(ctx, img, w, h) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = w / h;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (imgRatio > canvasRatio) {
      sw = img.naturalHeight * canvasRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / canvasRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  }

  function drawWatermark(ctx, w, h, config) {
    const text = (config.WATERMARK_TEXT || '').trim();
    if (!text) return;

    ctx.save();
    ctx.globalAlpha = Number(config.WATERMARK_OPACITY) || 0.14;
    ctx.fillStyle = '#f8e6b8';
    ctx.strokeStyle = 'rgba(9, 21, 41, 0.45)';
    ctx.lineWidth = Math.max(1, w * 0.004);
    ctx.font = `600 ${Math.round(w * 0.065)}px "Sarabun", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6);

    const stepY = h * 0.28;
    for (let y = -stepY; y <= stepY; y += stepY) {
      ctx.strokeText(text, 0, y);
      ctx.fillText(text, 0, y);
    }
    ctx.restore();
  }

  /**
   * วาดลายหลังไพ่จำลอง (ใช้เฉพาะกรณีโหลด back.webp ไม่ได้)
   */
  function drawFallbackBack(ctx, w, h) {
    const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.05, w / 2, h / 2, h * 0.65);
    grad.addColorStop(0, '#132a4f');
    grad.addColorStop(1, '#071122');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#d4af5f';
    ctx.lineWidth = Math.max(2, w * 0.012);
    const pad = w * 0.06;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    ctx.strokeStyle = 'rgba(212, 175, 95, 0.5)';
    ctx.lineWidth = Math.max(1, w * 0.005);
    ctx.strokeRect(pad * 1.5, pad * 1.5, w - pad * 3, h - pad * 3);

    // วงกลมรัศมีตรงกลาง
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.22, 0, Math.PI * 2);
    ctx.strokeStyle = '#e6c87d';
    ctx.lineWidth = Math.max(1.5, w * 0.008);
    ctx.stroke();
  }

  /**
   * วาดไพ่จำลองสำหรับใบที่ยังไม่ได้อัปภาพจริง (Placeholder)
   */
  function drawPlaceholderFront(ctx, w, h, card) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#f7f0df');
    grad.addColorStop(0.55, '#efe2c2');
    grad.addColorStop(1, '#e4cfa3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // กรอบสีกรมท่าและทอง
    const pad = w * 0.055;
    ctx.strokeStyle = '#152d52';
    ctx.lineWidth = Math.max(2, w * 0.014);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    ctx.strokeStyle = '#b98b34';
    ctx.lineWidth = Math.max(1, w * 0.006);
    ctx.strokeRect(pad * 1.45, pad * 1.45, w - pad * 2.9, h - pad * 2.9);

    // วงรัศมีด้านหลังเลขไทย
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.45, w * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(21, 45, 82, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(185, 139, 52, 0.55)';
    ctx.lineWidth = Math.max(1.5, w * 0.006);
    ctx.stroke();
    ctx.restore();

    // เลขไทยด้านบน
    ctx.fillStyle = '#152d52';
    ctx.font = `700 ${Math.round(w * 0.11)}px "Noto Serif Thai", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.thaiNum, w / 2, h * 0.16);

    // เลขรหัส 3 หลักตรงกลาง
    ctx.fillStyle = '#152d52';
    ctx.font = `700 ${Math.round(w * 0.18)}px "Noto Serif Thai", Georgia, serif`;
    ctx.fillText(card.code, w / 2, h * 0.45);

    // ข้อความบอกสถานะรออัปภาพ
    ctx.fillStyle = '#6b5323';
    ctx.font = `500 ${Math.round(w * 0.052)}px "Sarabun", system-ui, sans-serif`;
    ctx.fillText(`ไพ่ใบที่ ${card.id}`, w / 2, h * 0.68);

    ctx.fillStyle = 'rgba(21, 45, 82, 0.58)';
    ctx.font = `400 ${Math.round(w * 0.038)}px "Sarabun", system-ui, sans-serif`;
    ctx.fillText(`(รออัปโหลด ${card.code}.webp)`, w / 2, h * 0.75);
  }

  async function renderCardBack(canvas, config, width = 320, height = 480, theme = 'dark') {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const img = await getBackImage(config, theme);
    ctx.clearRect(0, 0, width, height);
    if (img) {
      drawCover(ctx, img, width, height);
    } else {
      drawFallbackBack(ctx, width, height);
    }
  }

  async function renderCardFront(canvas, card, config, width = 480, height = 720) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const img = await loadCardImageWithFallback(config, card.code);

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    if (card.reversed) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(Math.PI);
      ctx.translate(-width / 2, -height / 2);
    }
    if (img) {
      drawCover(ctx, img, width, height);
    } else {
      drawPlaceholderFront(ctx, width, height, card);
    }
    ctx.restore();

    drawWatermark(ctx, width, height, config);
  }

  /**
   * โหลดภาพหน้าไพ่ล่วงหน้าตั้งแต่ตอนวางคว่ำ เพื่อให้พลิกแล้วขึ้นทันที
   */
  function preloadCardFront(card, config) {
    loadCardImageWithFallback(config, card.code);
  }

  window.CardRenderer = {
    loadCardIndex,
    getAvailableCardIds,
    getBackImage,
    preloadBackImages,
    renderCardBack,
    renderCardFront,
    preloadCardFront,
  };
})();
