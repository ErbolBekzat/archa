import type { PricingCollection, PricingProduct, PricingPromo, PromoSchedule } from "./pricing";
import { isLive } from "./pricing";

/** Promotion row as stored in the `promotions` table */
export interface PromotionRow extends PricingPromo, PromoSchedule {
  shop_id: string;
  description: string;
  image: string;
  fullscreen: boolean;
  sort_rank: number;
  created_at: string;
}

export interface StockRow {
  product_id: string;
  available?: number | null;
  stock?: number | null;
  variants?: Record<string, number> | null;
}

export interface ProductRow {
  id: string;
  name: string;
  category: string | null;
  price: number;
  unit_cost: number;
  sizes: string[];
}

/** Stock a sale can take: per variant for products with sizes, otherwise the free (unreserved) total */
export function pricingProduct(p: ProductRow, st: StockRow | undefined): PricingProduct {
  const available = Number(st?.available ?? st?.stock ?? 0);
  const stock = new Map<string | null, number>();
  if (p.sizes.length) {
    for (const key of p.sizes) stock.set(key, Math.max(0, Math.min(available, Number(st?.variants?.[key] ?? 0))));
  } else {
    stock.set(null, Math.max(0, available));
  }
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    price: Number(p.price),
    cost: Number(p.unit_cost),
    stock,
  };
}

export function collectionsFrom(items: { collection_id: string; product_id: string }[]): PricingCollection[] {
  const map = new Map<string, string[]>();
  for (const i of items) map.set(i.collection_id, [...(map.get(i.collection_id) ?? []), i.product_id]);
  return [...map].map(([id, products]) => ({ id, products }));
}

export function livePromos(
  rows: PromotionRow[],
  usage: { promo_id: string; uses: number }[],
  channel: "online" | "pos",
  nowMs = Date.now(),
): PricingPromo[] {
  const uses = new Map(usage.map((u) => [u.promo_id, Number(u.uses)]));
  return rows
    .filter((p) => isLive(p, channel, nowMs, uses.get(p.id) ?? 0))
    .map((p) => ({ ...p, value: Number(p.value), minimum: Number(p.minimum) }));
}
