/**
 * ระบบตรวจจับและแจ้งเตือนเมื่อมีการอัปเดตแอพหรือเพิ่มภาพไพ่ใหม่บน GitHub Pages
 * - ตรวจเช็กไฟล์ ./version.json แบบไม่ใช้แคช (cache: 'no-store')
 * - เช็กตอนเปิดแอพ, ตอนสลับกลับเข้าแอพ (visibilitychange), และทุก 5 นาที
 * - รองรับทั้ง Android Chrome และ iPhone Safari (รวมถึงโหมด Add to Home Screen)
 */
(function () {
  const STORAGE_KEY = 'tarot108_app_version';
  const CHECK_INTERVAL_MS = 5 * 60 * 1000;

  let loadedVersion = null;
  let pendingVersion = null;
  let dismissedVersion = null;

  async function fetchServerVersion() {
    try {
      const url = `./version.json?t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.version) return null;
      return data;
    } catch (_) {
      return null;
    }
  }

  function showBanner(data) {
    const banner = document.getElementById('updateBanner');
    const msgEl = document.getElementById('updateBannerMsg');
    if (!banner || !msgEl) return;

    const cardsText =
      typeof data.cards === 'number' && data.cards > 0 ? ` (ไพ่พร้อมใช้ ${data.cards} ใบ)` : '';
    msgEl.textContent = `มีอัปเดตแอพเวอร์ชันใหม่${cardsText}`;
    pendingVersion = data.version;
    banner.hidden = false;
  }

  function hideBanner() {
    const banner = document.getElementById('updateBanner');
    if (banner) banner.hidden = true;
  }

  async function checkForUpdate(isInitial) {
    const data = await fetchServerVersion();
    if (!data) return;

    let savedVersion = null;
    try {
      savedVersion = localStorage.getItem(STORAGE_KEY);
    } catch (_) {}

    if (isInitial) {
      if (!savedVersion) {
        // เปิดใช้งานครั้งแรก: บันทึกเวอร์ชันปัจจุบันไว้เป็นฐาน
        loadedVersion = data.version;
        try {
          localStorage.setItem(STORAGE_KEY, data.version);
        } catch (_) {}
        return;
      }

      if (savedVersion !== data.version) {
        // เปิดแอพขึ้นมาแล้วพบว่าเซิร์ฟเวอร์มีเวอร์ชันใหม่กว่าที่เคยบันทึกไว้
        loadedVersion = savedVersion;
        if (dismissedVersion !== data.version) {
          showBanner(data);
        }
      } else {
        loadedVersion = data.version;
      }
      return;
    }

    // เช็กระหว่างใช้งานหรือตอนสลับกลับเข้าแอพ
    if (loadedVersion && data.version !== loadedVersion && dismissedVersion !== data.version) {
      showBanner(data);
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

    // 2. ล้าง sessionStorage และ localStorage (เก็บค่าธีมมืด/สว่างไว้ให้ผู้ใช้ไม่เสียการตั้งค่า)
    let savedTheme = null;
    try {
      savedTheme = localStorage.getItem('tarot108_theme');
      localStorage.clear();
      if (savedTheme) localStorage.setItem('tarot108_theme', savedTheme);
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

    let latestVersion = pendingVersion;
    if (manualTrigger || !latestVersion) {
      const latest = await fetchServerVersion();
      if (latest && latest.version) {
        latestVersion = latest.version;
      }
    }

    await clearCachesAndStorage(latestVersion);

    // บังคับโหลดหน้าใหม่แบบล้างแคชพารามิเตอร์ เพื่อให้ Safari PWA และ Chrome ดึงไฟล์ล่าสุดทันที
    const cleanUrl = window.location.href.split('?')[0];
    const stamp = encodeURIComponent(latestVersion || String(Date.now()));
    window.location.replace(`${cleanUrl}?v=${stamp}&t=${Date.now()}`);
  }

  function initUpdater() {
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
        dismissedVersion = pendingVersion;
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
