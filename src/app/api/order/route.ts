import { createClient } from "@supabase/supabase-js";
import { revalidateTag } from "next/cache";
import { PricingError, quote, type CartLine } from "@/lib/pricing";
import {
  collectionsFrom,
  livePromos,
  pricingProduct,
  type ProductRow,
  type PromotionRow,
  type StockRow,
} from "@/lib/shop-pricing";

/**
 * Customer orders from the public catalog.
 * Prices are always calculated here, with live promotions and stock, never
 * taken from the browser. The order is saved by `place_order_priced`, which
 * only the service role can call and which re-checks stock and promotions.
 */

const KNOWN = ["changed", "out_of_stock", "product_unavailable", "name_phone_required", "shop_not_found", "bad_quantity", "bad size"];

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !url) return reply({ error: "not_configured" }, 503);

  let body: {
    slug?: string; name?: string; phone?: string; comment?: string;
    channel?: string; cart?: CartLine[]; expected_total?: number;
  };
  try {
    body = await request.json();
  } catch {
    return reply({ error: "invalid" }, 400);
  }
  const { slug, name = "", phone = "", comment = "", channel = "form", cart, expected_total } = body;
  if (typeof slug !== "string" || !/^[a-z0-9-]{3,40}$/.test(slug) || !Array.isArray(cart) || !cart.length || cart.length > 50)
    return reply({ error: "invalid" }, 400);
  if (!["form", "whatsapp", "telegram"].includes(channel)) return reply({ error: "invalid" }, 400);
  if (!name.trim() || phone.trim().length < 5) return reply({ error: "name_phone_required" }, 400);
  const lines: CartLine[] = cart.map((l) => ({
    product_id: String(l?.product_id ?? ""),
    size: l?.size == null || l.size === "" ? null : String(l.size),
    qty: Number(l?.qty),
  }));

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: shop } = await db.from("shops").select("id").eq("slug", slug).eq("is_active", true).maybeSingle();
  if (!shop) return reply({ error: "shop_not_found" }, 404);

  const [promoRes, itemRes] = await Promise.all([
    db.from("promotions").select("*").eq("shop_id", shop.id),
    db.from("collection_items").select("collection_id, product_id, collections!inner(is_published)")
      .eq("shop_id", shop.id).eq("collections.is_published", true),
  ]);
  if (promoRes.error || itemRes.error) return reply({ error: "unavailable" }, 503);
  const promoRows = (promoRes.data ?? []) as PromotionRow[];
  const usage = promoRows.length
    ? ((await db.from("promotion_usage").select("promo_id, uses").in("promo_id", promoRows.map((p) => p.id))).data ?? [])
    : [];
  const promos = livePromos(promoRows, usage, "online");

  // Products in the cart plus gift products of live promotions
  const giftIds = promos.flatMap((p) => (p.kind === "gift" && p.gift_product_id ? [p.gift_product_id] : []));
  const ids = [...new Set([...lines.map((l) => l.product_id), ...giftIds])].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const [prodRes, stockRes] = await Promise.all([
    db.from("products").select("id, name, category, price, unit_cost, sizes, is_published, is_archived")
      .eq("shop_id", shop.id).in("id", ids),
    db.from("product_stock").select("product_id, available, stock, variants").in("product_id", ids),
  ]);
  if (prodRes.error || stockRes.error) return reply({ error: "unavailable" }, 503);
  const stock = new Map(((stockRes.data ?? []) as StockRow[]).map((s) => [s.product_id, s]));
  const products = ((prodRes.data ?? []) as (ProductRow & { is_published: boolean; is_archived: boolean })[])
    .filter((p) => !p.is_archived && (p.is_published || giftIds.includes(p.id)))
    .map((p) => pricingProduct(p, stock.get(p.id)));
  // Customers can only order published products; gifts are added by the engine
  const published = new Set(((prodRes.data ?? []) as { id: string; is_published: boolean }[]).filter((p) => p.is_published).map((p) => p.id));
  if (lines.some((l) => !published.has(l.product_id))) return reply({ error: "product_unavailable" }, 409);

  let priced;
  try {
    priced = quote(products, collectionsFrom(itemRes.data ?? []), promos, lines, "online");
  } catch (e) {
    return reply({ error: e instanceof PricingError ? e.message : "invalid" }, 409);
  }
  const summary = {
    total: priced.total,
    savings: priced.savings,
    rows: priced.rows.map(({ product_id, size, name, qty, unit_price, discount, promo_name, gift, net }) =>
      ({ product_id, size, name, qty, unit_price, discount, promo_name, gift, net })),
  };
  // The customer must see the same total they are about to order
  if (typeof expected_total !== "number" || Math.abs(expected_total - priced.total) > 0.005)
    return reply({ error: "changed", quote: summary }, 409);

  const { data, error } = await db.rpc("place_order_priced", {
    p_slug: slug,
    p_name: name,
    p_phone: phone,
    p_comment: comment,
    p_channel: channel,
    p_rows: priced.rows.map((r) => ({
      product_id: r.product_id, size: r.size, qty: r.qty,
      unit_price: r.unit_price, discount: r.discount, promo_id: r.promo_id,
    })),
  });
  if (error) {
    const code = KNOWN.find((k) => error.message.includes(k)) ?? "unavailable";
    return reply({ error: code === "bad size" ? "product_unavailable" : code }, code === "unavailable" ? 503 : 409);
  }
  revalidateTag(`catalog:${slug}`, "max");
  return reply({ ...(data as { number: number; total: number }), quote: summary });
}
