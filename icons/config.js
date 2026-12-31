/**
 * การตั้งค่าหลักของสำรับไพ่ 108 ใบ
 * แก้ไขเฉพาะไฟล์นี้เมื่อต้องการเปลี่ยนชื่อแอพ ลายน้ำ หรือจำนวนไพ่ที่อัปภาพเสร็จแล้ว
 */
window.DECK_CONFIG = {
  // ชื่อแอพที่แสดงบนหัวเว็บ (เปลี่ยนเป็นชื่อสำรับของคุณได้เลย)
  APP_TITLE: 'สำรับไพ่ ๑๐๘',
  APP_SUBTITLE: 'ตั้งจิต สับไพ่ แล้วตีความจากภาพด้วยตัวคุณเอง',

  // จำนวนไพ่ทั้งหมดในสำรับ
  TOTAL_CARDS: 108,

  // โฟลเดอร์และนามสกุลไฟล์ภาพ (ใช้ relative path เพื่อให้ทำงานบน GitHub Pages ได้ทันที)
  CARDS_DIR: './assets/cards',
  BACK_IMAGE: './assets/cards/back.webp',             // หลังไพ่โหมดมืด (กรมท่าเข้ม–ทอง)
  BACK_IMAGE_LIGHT: './assets/cards/back-light.webp', // หลังไพ่โหมดสว่าง (งาช้าง–เบญจรงค์)
  IMAGE_EXT: 'webp',

  // โหมดทยอยอัปภาพ:
  // - ถ้า READY_ONLY_MODE = false: สุ่มครบทั้ง 108 ใบ (ใบที่ยังไม่อัปภาพจะแสดงไพ่จำลองอัตโนมัติ)
  // - ถ้า READY_ONLY_MODE = true: สุ่มเฉพาะใบที่ระบุใน READY_COUNT หรือ READY_LIST เท่านั้น
  READY_ONLY_MODE: false,

  // ใช้เมื่อ READY_ONLY_MODE = true:
  // ถ้าระบุ READY_LIST เช่น [1, 2, 6, 10] จะสุ่มเฉพาะเลขในรายการนี้
  // ถ้าปล่อย READY_LIST ว่าง [] จะสุ่มตั้งแต่ 1 ถึง READY_COUNT (เช่น 1..20)
  READY_COUNT: 108,
  READY_LIST: [],

  // ลายน้ำโปร่งแสงที่วาดทับบนภาพไพ่ใน <canvas> (ปล่อยว่าง '' ถ้าไม่ต้องการแสดงลายน้ำ)
  WATERMARK_TEXT: '',
  WATERMARK_OPACITY: 0.14,

  // ค่าเริ่มต้นของสวิตช์ต่างๆ
  DEFAULT_ALLOW_REVERSED: false,
  DEFAULT_SHOW_ORDER_BADGE: true,
  DEFAULT_DRAW_STYLE: 'pick', // 'pick' = เลือกหยิบเองจากกองคลี่, 'quick' = สุ่มวางลงโต๊ะทันที
};
