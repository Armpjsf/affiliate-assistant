export type Product = {
  itemId: string;
  name: string;
  price: number;
  commissionRate: number; // 0.12 = 12%
  commission: number; // ฿ ต่อชิ้นโดยประมาณ
  sales: number; // ยอดขายสะสม (ตามที่ Shopee รายงาน)
  rating: number;
  imageUrl: string;
  shopName: string;
  productLink: string;
  affiliateLink: string; // offerLink — ลิงก์ที่ผูกรหัสนายหน้าแล้ว
  niche: string;
  keyword: string;
};

export type Scored = Product & {
  score: number;
  salesPerDay: number | null; // null = ยังไม่มีประวัติพอคำนวณ
  reasons: string[];
};

export type Copy = {
  hook: string;
  caption: string;
  hashtags: string[];
  searchTerm: string; // คำค้นสั้นๆ ไว้หาสินค้าตัวเดียวกันใน TikTok Shop
  tiktok: { hook: string; script: string[]; cta: string };
  source: 'gemini' | 'ollama' | 'template';
};

export type Pick = Scored & { copy: Copy };
