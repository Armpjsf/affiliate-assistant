// Shopee Affiliate Open API (GraphQL)
// Auth: Authorization: SHA256 Credential={AppId}, Timestamp={ts}, Signature={sha256(AppId+ts+payload+Secret)}
import { createHash } from 'node:crypto';
import { config, type Niche } from './config.ts';
import type { Product } from './types.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function gql<T>(query: string): Promise<T> {
  const { appId, secret, endpoint } = config.shopee;
  const payload = JSON.stringify({ query });
  const ts = Math.floor(Date.now() / 1000);
  const signature = createHash('sha256').update(`${appId}${ts}${payload}${secret}`).digest('hex');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${ts}, Signature=${signature}`,
    },
    body: payload,
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as { data?: T; errors?: { message: string; extensions?: unknown }[] };
  if (!res.ok || body.errors?.length) {
    const msg = body.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    throw new Error(`Shopee API: ${msg}`);
  }
  return body.data as T;
}

type OfferNode = {
  itemId: number | string;
  productName: string;
  commissionRate: string;
  commission: string;
  price: string;
  priceMin?: string;
  sales: number;
  ratingStar: string;
  imageUrl: string;
  shopName: string;
  productLink: string;
  offerLink: string;
};

// sortType: 1=เกี่ยวข้อง 2=ขายดีสุด 3=ราคาสูง→ต่ำ 4=ราคาต่ำ→สูง 5=ค่าคอมสูงสุด
export async function searchProducts(keyword: string, sortType = 2, limit = 30): Promise<OfferNode[]> {
  const q = `{
    productOfferV2(keyword: ${JSON.stringify(keyword)}, sortType: ${sortType}, page: 1, limit: ${limit}) {
      nodes { itemId productName commissionRate commission price priceMin sales ratingStar imageUrl shopName productLink offerLink }
    }
  }`;
  const data = await gql<{ productOfferV2: { nodes: OfferNode[] } }>(q);
  return data.productOfferV2?.nodes ?? [];
}

function toProduct(n: OfferNode, niche: string, keyword: string): Product {
  const price = Number(n.priceMin || n.price) || 0;
  const rate = Number(n.commissionRate) || 0;
  return {
    itemId: String(n.itemId),
    name: n.productName,
    price,
    commissionRate: rate,
    commission: Number(n.commission) || +(price * rate).toFixed(2),
    sales: Number(n.sales) || 0,
    rating: Number(n.ratingStar) || 0,
    imageUrl: n.imageUrl,
    shopName: n.shopName,
    productLink: n.productLink,
    affiliateLink: n.offerLink,
    niche,
    keyword,
  };
}

/** ค้นทุกคีย์เวิร์ดของทุกหมวด ทั้งแบบ "ขายดี" และ "ค่าคอมสูง" แล้วรวม/ตัดซ้ำ */
export async function fetchCandidates(niches: Niche[]): Promise<Product[]> {
  const byId = new Map<string, Product>();
  let failures = 0;
  for (const niche of niches) {
    for (const kw of niche.keywords) {
      for (const sortType of [2, 5]) {
        try {
          for (const n of await searchProducts(kw, sortType)) {
            const p = toProduct(n, niche.id, kw);
            if (!byId.has(p.itemId)) byId.set(p.itemId, p);
          }
        } catch (e) {
          failures++;
          console.warn(`  ⚠ ค้น "${kw}" ไม่สำเร็จ: ${(e as Error).message}`);
          if (failures >= 5 && byId.size === 0) throw e; // key ผิด/ยังไม่อนุมัติ — หยุดเลย ไม่ต้องยิงต่อ
        }
        await sleep(400);
      }
    }
  }
  return [...byId.values()];
}
