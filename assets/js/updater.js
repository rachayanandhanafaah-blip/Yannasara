/**
 * ระบบตรวจจับและแจ้งเตือนเมื่อมีการอัปเดตแอพหรือเพิ่มภาพไพ่ใหม่บน GitHub Pages
 * - ตรวจเช็กไฟล์ ./version.json แบบไม่ใช้แคช (cache: 'no-store')
 * - เช็กตอนเปิดแอพ, ตอนสลับกลับเข้าแอพ (visibilitychange), และทุก 5 นาที
 * - รองรับทั้ง Android Chrome และ iPhone Safari (รวมถึงโหมด Add to Home Screen)
 */
(function () {
  const STORAGE_KEY = 'tarot108_last_updated_at';
  const CHECK_INTERVAL_MS = 5 * 60 * 1000;

  let loadedStamp = null;
  let pendingStamp = null;
  let dismissedStamp = null;

  function makeVersionStamp(data) {
    if (!data) return '';
    // เทียบจากวัน-เวลาปรับปรุงล่าสุดเป็นหลัก (ระดับวินาที) คู่กับเลขรุ่น
    return String(data.updatedAt || data.version || '').trim();
  }

  function formatThaiDateTime(dateStr) {
    if (!dateStr) return '-';
    const hasTime = String(dateStr).includes('T');
    const d = new Date(hasTime ? dateStr : `${dateStr}T00:00:00+07:00`);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    try {
      const datePart = new Intl.DateTimeFormat('th-TH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'Asia/Bangkok',
      }).format(d);
      if (!hasTime) return datePart;
      const timePart = new Intl.DateTimeFormat('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Bangkok',
      }).format(d);
      return `${datePart} เวลา ${timePart} น.`;
    } catch (_) {
      return String(dateStr);
    }
  }

  function updateAboutPanel(data, hasUpdate) {
    const cfg = window.DECK_CONFIG || {};
    const creatorEl = document.getElementById('aboutCreator');
    const verEl = document.getElementById('aboutVersion');
    const dateEl = document.getElementById('aboutUpdatedAt');
    const statusEl = document.getElementById('aboutUpdateStatus');

    const creator = (data && data.creator) || cfg.APP_CREATOR || 'เจ้าฟ้า (ตุนท์ วิชธุว แพรขาว)';
    const version = (data && data.version) || cfg.APP_VERSION || '3.6';
    const updatedAt = (data && data.updatedAt) || cfg.LAST_UPDATED || '';

    if (creatorEl) creatorEl.textContent = creator;
    if (verEl) verEl.textContent = version;
    if (dateEl && updatedAt) dateEl.textContent = formatThaiDateTime(updatedAt);
    if (statusEl) {
      statusEl.textContent = hasUpdate ? 'มีอัปเดตใหม่' : 'เวอร์ชันล่าสุด';
      statusEl.classList.toggle('has-update', Boolean(hasUpdate));
    }
  }

  async function fetchServerVersion() {
    try {
      const url = `./version.json?t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || (!data.updatedAt && !data.version)) return null;
      return data;
    } catch (_) {
      return null;
    }
  }

  function showBanner(data) {
    const banner = document.getElementById('updateBanner');
    const msgEl = document.getElementById('updateBannerMsg');
    if (!banner || !msgEl) return;

    const verText = data.version ? `รุ่น ${data.version}` : 'เวอร์ชันใหม่';
    const dateText = data.updatedAt ? ` • ${formatThaiDateTime(data.updatedAt)}` : '';
    msgEl.textContent = `มีอัปเดตแอพใหม่ (${verText}${dateText})`;
    pendingStamp = makeVersionStamp(data);
    banner.hidden = false;
    updateAboutPanel(data, true);
  }

  function hideBanner() {
    const banner = document.getElementById('updateBanner');
    if (banner) banner.hidden = true;
  }

  async function checkForUpdate(isInitial) {
    const data = await fetchServerVersion();
    if (!data) {
      if (isInitial) updateAboutPanel(null, false);
      return;
    }

    const serverStamp = makeVersionStamp(data);
    const cfg = window.DECK_CONFIG || {};
    const localConfigStamp = String(cfg.LAST_UPDATED || '').trim();

    let savedStamp = null;
    try {
      savedStamp = localStorage.getItem(STORAGE_KEY);
    } catch (_) {}

    if (isInitial) {
      // เทียบทั้งเวลาที่บันทึกไว้ในเครื่องผู้ใช้ และเวลาในไฟล์ config.js ที่เบราว์เซอร์แคชไว้
      const clientStamp = savedStamp || localConfigStamp;

      if (!clientStamp) {
        loadedStamp = serverStamp;
        try {
          localStorage.setItem(STORAGE_KEY, serverStamp);
        } catch (_) {}
        updateAboutPanel(data, false);
        return;
      }

      if (clientStamp !== serverStamp) {
        loadedStamp = clientStamp;
        if (dismissedStamp !== serverStamp) {
          showBanner(data);
        } else {
          updateAboutPanel(data, true);
        }
      } else {
        loadedStamp = serverStamp;
        try {
          localStorage.setItem(STORAGE_KEY, serverStamp);
        } catch (_) {}
        updateAboutPanel(data, false);
      }
      return;
    }

    // เช็กระหว่างใช้งานหรือตอนสลับกลับเข้าแอพ: ถ้าวัน-เวลาบนเซิร์ฟเวอร์ไม่ตรงกับฝั่งผู้ใช้ให้แจ้งเตือนทันที
    if (loadedStamp && serverStamp !== loadedStamp) {
      if (dismissedStamp !== serverStamp) {
        showBanner(data);
      } else {
        updateAboutPanel(data, true);
      }
    } else {
      updateAboutPanel(data, false);
    }
  }

  function clearSiteCookies() {
    if (!document.cookie) return;
    const cookies = document.cookie.split(';');
    const paths = ['/', window.location.pathname];
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length > 0) {
      paths.push(`/${parts[0]}`);
      paths.push(`/${parts[0]}/`);
    }

    cookies.forEach((raw) => {
      const eqIdx = raw.indexOf('=');
      const name = (eqIdx > -1 ? raw.slice(0, eqIdx) : raw).trim();
      if (!name) return;
      paths.forEach((p) => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${p}`;
      });
    });
  }

  async function clearCachesAndStorage(nextVersion) {
    // 1. ล้างคุกกี้ทั้งหมดของเว็บนี้
    try {
      clearSiteCookies();
    } catch (_) {}

    // 2. ล้าง sessionStorage และรีเซ็ตเฉพาะคีย์แคช (คงการตั้งค่าทั้งหมดของผู้ใช้ tarot108_* ไว้ครบ)
    const preservedPrefs = {};
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith('tarot108_') && key !== STORAGE_KEY) {
          preservedPrefs[key] = localStorage.getItem(key);
        }
      }
      localStorage.clear();
      Object.keys(preservedPrefs).forEach((key) => {
        if (preservedPrefs[key] !== null) {
          localStorage.setItem(key, preservedPrefs[key]);
        }
      });
      if (nextVersion) localStorage.setItem(STORAGE_KEY, nextVersion);
    } catch (_) {}

    try {
      sessionStorage.clear();
    } catch (_) {}

    // 3. ล้าง Cache Storage API (ถ้ามี)
    try {
      if ('caches' in window && window.caches && typeof window.caches.keys === 'function') {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch (_) {}

    // 4. ยกเลิก Service Worker เก่า (ถ้ามี)
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (_) {}

    // 5. ขอโหลดไฟล์หลักแบบข้ามแคชเบราว์เซอร์ (จำกัดเวลาสูงสุด 2.5 วินาทีเพื่อกันค้างตอนเน็ตช้า)
    try {
      const reloadPromise = Promise.allSettled([
        fetch('./index.html', { cache: 'reload' }),
        fetch('./assets/css/style.css', { cache: 'reload' }),
        fetch('./assets/js/app.js', { cache: 'reload' }),
        fetch('./assets/js/renderer.js', { cache: 'reload' }),
        fetch('./assets/js/config.js', { cache: 'reload' }),
        fetch('./assets/cards/cards-index.json', { cache: 'reload' }),
      ]);
      const timeoutPromise = new Promise((resolve) => setTimeout(resolve, 2500));
      await Promise.race([reloadPromise, timeoutPromise]);
    } catch (_) {}
  }

  async function applyUpdate(manualTrigger) {
    const manualBtn = document.getElementById('manualUpdateBtn');
    const applyBtn = document.getElementById('updateApplyBtn');
    if (manualBtn) {
      manualBtn.disabled = true;
      manualBtn.textContent = 'กำลังอัปเดต...';
    }
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.textContent = 'กำลังอัปเดต...';
    }

    let latestStamp = pendingStamp;
    if (manualTrigger || !latestStamp) {
      const latest = await fetchServerVersion();
      if (latest) {
        latestStamp = makeVersionStamp(latest);
      }
    }

    await clearCachesAndStorage(latestStamp);

    // บังคับโหลดหน้าใหม่แบบล้างแคชพารามิเตอร์ เพื่อให้ Safari PWA และ Chrome ดึงไฟล์ล่าสุดทันที
    const cleanUrl = window.location.href.split('?')[0];
    const stamp = encodeURIComponent(latestStamp || String(Date.now()));
    window.location.replace(`${cleanUrl}?v=${stamp}&t=${Date.now()}`);
  }

  function initUpdater() {
    updateAboutPanel(null, false);

    const applyBtn = document.getElementById('updateApplyBtn');
    const closeBtn = document.getElementById('updateCloseBtn');
    const manualBtn = document.getElementById('manualUpdateBtn');

    if (applyBtn) {
      applyBtn.addEventListener('click', () => applyUpdate(false));
    }
    if (manualBtn) {
      manualBtn.addEventListener('click', () => applyUpdate(true));
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        dismissedStamp = pendingStamp;
        hideBanner();
      });
    }

    // ลบ ?v=... ออกจากแถบ URL หลังรีโหลดเสร็จเพื่อให้ลิงก์สะอาดเหมือนเดิม
    if (window.location.search.includes('v=') && window.history && window.history.replaceState) {
      const cleanUrl = window.location.pathname + window.location.hash;
      window.history.replaceState({}, document.title, cleanUrl);
    }

    checkForUpdate(true);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate(false);
      }
    });

    setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForUpdate(false);
      }
    }, CHECK_INTERVAL_MS);
  }

  document.addEventListener('DOMContentLoaded', initUpdater);
})();
