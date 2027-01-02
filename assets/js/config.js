/**
 * การตั้งค่าหลักของสำรับไพ่ ญาณสาร (108 ใบ)
 */
window.DECK_CONFIG = {
  // ชื่อแอพและข้อมูลรุ่นที่แสดงบนหัวเว็บ / เมนูเกี่ยวกับแอพ
  APP_TITLE: 'ญาณสาร',
  APP_SUBTITLE: 'ตั้งจิต สับไพ่ แล้วตีความจากภาพด้วยตัวคุณเอง',
  APP_VERSION: '3.6',
  LAST_UPDATED: '2027-01-02T12:00:00+07:00',
  APP_CREATOR: 'เจ้าฟ้า (ตุนท์ วิชธุว แพรขาว)',

  // จำนวนไพ่ทั้งหมดในสำรับ
  TOTAL_CARDS: 108,

  // จำนวนใบสูงสุดในโหมด "จับไปเรื่อย" (แนะนำ 36 ใบ เพื่อให้ Safari/Chrome ไม่กินแรมจนค้าง)
  FREE_DRAW_MAX: 36,

  // โฟลเดอร์และไฟล์ภาพหลังไพ่
  CARDS_DIR: './assets/cards',
  BACK_IMAGE: './assets/cards/back.webp?v6',          // หลังไพ่โหมดมืด (กรมท่าเข้มเรียบ–บัวทองมินิมอล)
  BACK_IMAGE_LIGHT: './assets/cards/back-light.webp', // หลังไพ่โหมดสว่าง (ขาวงาช้าง–เบญจรงค์)
  IMAGE_EXT: 'webp',

  // ลายน้ำโปร่งแสงที่วาดทับบนภาพไพ่ใน <canvas> (ปล่อยว่าง '' ถ้าไม่ต้องการแสดงลายน้ำ)
  WATERMARK_TEXT: '',
  WATERMARK_OPACITY: 0.14,

  // ค่าเริ่มต้นของสวิตช์ในเมนูตั้งค่า
  DEFAULT_ALLOW_REVERSED: false,
  DEFAULT_SHOW_ORDER_BADGE: true,
};
