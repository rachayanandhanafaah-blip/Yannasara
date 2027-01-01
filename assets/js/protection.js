/**
 * ระบบป้องกันการเซฟและคัดลอกภาพระดับหน้าเว็บ (Multi-layer Protection)
 * - ปิดคลิกขวา / เมนูกดค้างบน Android Chrome และ iPhone Safari
 * - ปิดการลากภาพออก (dragstart)
 * - ปิดคีย์ลัด Ctrl/Cmd + S, Ctrl/Cmd + P, Ctrl/Cmd + U
 */
(function () {
  function initProtection() {
    // ป้องกันคลิกขวาและเมนูกดค้างบนภาพและแคนวาส
    document.addEventListener(
      'contextmenu',
      (e) => {
        if (
          e.target.closest(
            '.card-slot, .card-canvas, .card-shield, .ribbon-card, .grid-card, .lightbox-stage'
          )
        ) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    // ป้องกันการลากไฟล์ภาพออกนอกหน้าต่าง
    document.addEventListener(
      'dragstart',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );

    // ป้องกันคีย์ลัดเซฟหน้าเว็บหรือสั่งพิมพ์ภาพบนคอมพิวเตอร์
    document.addEventListener('keydown', (e) => {
      const key = (e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 's' || key === 'p' || key === 'u')) {
        e.preventDefault();
      }
    });
  }

  window.CardProtection = { initProtection };
})();
