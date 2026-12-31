/**
 * ระบบสุ่มไพ่แบบไม่ซ้ำใบ (Sampling without Replacement)
 * ใช้ Fisher-Yates Shuffle ร่วมกับ Web Crypto API (crypto.getRandomValues)
 */
(function () {
  const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];

  function toThaiNumerals(num) {
    return String(num)
      .split('')
      .map((ch) => (ch >= '0' && ch <= '9' ? THAI_DIGITS[Number(ch)] : ch))
      .join('');
  }

  function formatCardCode(id) {
    return String(id).padStart(3, '0');
  }

  /**
   * สุ่มจำนวนเต็มในช่วง [0, maxExclusive - 1] แบบไม่มีอคติ (Rejection Sampling)
   */
  function cryptoRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    const cryptoObj = window.crypto || window.msCrypto;
    if (!cryptoObj || !cryptoObj.getRandomValues) {
      return Math.floor(Math.random() * maxExclusive);
    }
    const maxUint32 = 0xffffffff;
    const limit = maxUint32 - ((maxUint32 + 1) % maxExclusive);
    const buf = new Uint32Array(1);
    let rand;
    do {
      cryptoObj.getRandomValues(buf);
      rand = buf[0];
    } while (rand > limit);
    return rand % maxExclusive;
  }

  function cryptoRandomBool() {
    return cryptoRandomInt(2) === 1;
  }

  /**
   * สร้างรายการเลขไพ่ตามการตั้งค่าใน DECK_CONFIG
   */
  function buildDeckIds(config) {
    const total = Math.max(1, Number(config.TOTAL_CARDS) || 108);
    if (config.READY_ONLY_MODE) {
      if (Array.isArray(config.READY_LIST) && config.READY_LIST.length > 0) {
        const unique = Array.from(
          new Set(
            config.READY_LIST.map((n) => Number(n)).filter(
              (n) => Number.isInteger(n) && n >= 1 && n <= total
            )
          )
        );
        if (unique.length > 0) return unique;
      }
      const readyCount = Math.min(total, Math.max(1, Number(config.READY_COUNT) || total));
      return Array.from({ length: readyCount }, (_, i) => i + 1);
    }
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  /**
   * สับอาร์เรย์ด้วย Fisher-Yates (คืนค่าอาร์เรย์ใหม่)
   */
  function fisherYatesShuffle(items) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * สร้างสำรับไพ่ที่สับแล้ว
   */
  function createShuffledDeck(config, allowReversed) {
    const ids = buildDeckIds(config);
    const shuffled = fisherYatesShuffle(ids);
    return shuffled.map((id) => ({
      id,
      code: formatCardCode(id),
      thaiNum: toThaiNumerals(id),
      reversed: allowReversed ? cryptoRandomBool() : false,
      revealed: false,
      drawnOrder: null,
    }));
  }

  /**
   * สับเฉพาะไพ่ที่เหลืออยู่ในกอง (สำหรับโหมดจับไปเรื่อย)
   */
  function reshuffleRemaining(deck, allowReversed) {
    const shuffled = fisherYatesShuffle(deck);
    return shuffled.map((card) => ({
      ...card,
      reversed: allowReversed ? cryptoRandomBool() : false,
    }));
  }

  window.DeckShuffle = {
    toThaiNumerals,
    formatCardCode,
    createShuffledDeck,
    reshuffleRemaining,
  };
})();
