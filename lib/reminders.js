// เตือนความจำตามวันที่ — โผล่บนสุดของสรุปเช้าในช่วงวันที่กำหนด (เผื่อพลาดวันแรก เลยให้ช่วงหลายวัน)
const REMINDERS = [
  {
    from: '2026-11-06',
    to: '2026-11-10',
    text: 'ครบ 30 วันหลังปิดร้าน TikTok แล้ว → สมัคร "นายหน้า/ครีเอเตอร์" TikTok Shop ได้เลย (ห้ามเข้า Seller Center / เปิดร้าน) แล้วเพิ่มสินค้าขายดีจาก Shopee เข้าโชว์เคสก่อน 11.11',
  },
];

/** @param {{y:number,m:number,d:number}} now วันที่เวลาไทย */
export function remindersFor({ y, m, d }) {
  const today = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return REMINDERS.filter((r) => today >= r.from && today <= r.to).map((r) => r.text);
}
