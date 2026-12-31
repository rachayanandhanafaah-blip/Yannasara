/**
 * ตัววาดภาพไพ่ลงบน <canvas> (แทนการใช้แท็ก <img> ตรงๆ)
 * - แคชภาพที่โหลดแล้วในหน่วยความจำ ไม่โหลดซ้ำ
 * - ถ้าไฟล์ภาพ 001.webp..108.webp ยังไม่ได้อัปโหลด จะวาดไพ่จำลองลายไทยให้โดยอัตโนมัติ
 * - รองรับการวาดลายน้ำโปร่งแสง (Watermark) และไพ่กลับหัว (Reversed)
 */
(function () {
  const imageCache = new Map();
  let cardIndexPromise = null;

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
   * โหลดแผนที่ชื่อไฟล์จาก assets/cards/cards-index.json
   * รองรับชื่อไฟล์ที่มีช่องว่างและภาษาไทย เช่น "001 ตั้งจิตให้มั่น.webp"
   */
  function loadCardIndex(config) {
    if (!cardIndexPromise) {
      const dir = (config.CARDS_DIR || './assets/cards').replace(/\/+$/, '');
      const indexUrl = `${dir}/cards-index.json`;
      cardIndexPromise = fetch(indexUrl, { cache: 'no-cache' })
        .then((res) => (res.ok ? res.json() : {}))
        .catch(() => ({}));
    }
    return cardIndexPromise;
  }

  async function resolveCardImageUrl(config, code) {
    const dir = (config.CARDS_DIR || './assets/cards').replace(/\/+$/, '');
    const ext = (config.IMAGE_EXT || 'webp').replace(/^\.+/, '');
    const index = await loadCardIndex(config);
    if (index && typeof index[code] === 'string' && index[code].trim()) {
      return `${dir}/${encodeURIComponent(index[code].trim())}`;
    }
    return `${dir}/${code}.${ext}`;
  }

  function getBackImageUrl(config, theme) {
    if (theme === 'light' && config.BACK_IMAGE_LIGHT) {
      return config.BACK_IMAGE_LIGHT;
    }
    return config.BACK_IMAGE;
  }

  async function getBackImage(config, theme = 'dark') {
    const primaryUrl = getBackImageUrl(config, theme);
    const img = await loadImage(primaryUrl);
    if (img) return img;
    if (primaryUrl !== config.BACK_IMAGE) {
      return loadImage(config.BACK_IMAGE);
    }
    return null;
  }

  function preloadBackImages(config) {
    loadImage(config.BACK_IMAGE);
    if (config.BACK_IMAGE_LIGHT) {
      loadImage(config.BACK_IMAGE_LIGHT);
    }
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
    const url = await resolveCardImageUrl(config, card.code);
    const img = await loadImage(url);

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
    resolveCardImageUrl(config, card.code).then((url) => loadImage(url));
  }

  window.CardRenderer = {
    loadCardIndex,
    getBackImage,
    preloadBackImages,
    renderCardBack,
    renderCardFront,
    preloadCardFront,
  };
})();
