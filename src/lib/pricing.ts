/**
 * Promotion pricing engine (ported from the Phase 1 prototype).
 *
 * Picks the combination of live promotions that saves the customer the most.
 * Output rows each carry ONE discount fraction, rounded to 4 decimals, and the
 * totals use the database's formula round(qty × price × (1 − discount), 2), so
 * the price shown is exactly the price stored in `sales` / `order_items`.
 *
 * Used by the till (signed-in staff, in the browser), the catalog preview, and
 * the /api/order route, which is the only trusted path for customer orders.
 */

export type PromoKind = "percent" | "fixed" | "bundle" | "second" | "gift" | "minimum";
export type PromoChannel = "online" | "pos" | "both";

export interface PricingPromo {
  id: string;
  name: string;
  kind: PromoKind;
  value: number;
  buy: number;
  free: number;
  minimum: number;
  gift_product_id: string | null;
  gift_size: string | null;
  scope: "all" | "products" | "category" | "collection";
  targets: string[];
}

export interface PromoSchedule {
  enabled: boolean;
  starts_at: string | null;
  ends_at: string | null;
  channel: PromoChannel;
  usage_limit: number;
}

export interface PricingProduct {
  id: string;
  name: string;
  category: string | null;
  price: number;
  cost: number;
  /** stock per variant key (`null` key for products without sizes) */
  stock: Map<string | null, number>;
}

export interface PricingCollection {
  id: string;
  products: string[];
}

export interface CartLine {
  product_id: string;
  size: string | null;
  qty: number;
  /** manual discount in percent (till only); replaces promotions on that line */
  manual?: number;
}

export interface PricedRow {
  product_id: string;
  size: string | null;
  name: string;
  qty: number;
  unit_price: number;
  unit_cost: number;
  /** fraction 0..1, 4 decimals, as stored in the database */
  discount: number;
  promo_id: string | null;
  promo_name: string | null;
  gift: boolean;
  manual: boolean;
  /** amount paid for the row, database rounding */
  net: number;
}

export interface Quote {
  rows: PricedRow[];
  gross: number;
  total: number;
  savings: number;
  profit: number;
  /** true when group offers were skipped because the basket was too large */
  simplified: boolean;
}

export class PricingError extends Error {}

/** Live = switched on, inside its dates, right channel, usage limit not reached */
export function isLive(p: PromoSchedule, channel: "online" | "pos", nowMs: number, uses = 0) {
  return (
    p.enabled &&
    (!p.starts_at || Date.parse(p.starts_at) <= nowMs) &&
    (!p.ends_at || Date.parse(p.ends_at) >= nowMs) &&
    (p.channel === "both" || p.channel === channel) &&
    (!p.usage_limit || uses < p.usage_limit)
  );
}

export function applies(p: PricingPromo, item: PricingProduct, collections: PricingCollection[]) {
  switch (p.scope) {
    case "all":
      return true;
    case "products":
      return p.targets.includes(item.id);
    case "category":
      return !!item.category && p.targets.includes(item.category);
    case "collection":
      return collections.some((c) => p.targets.includes(c.id) && c.products.includes(item.id));
  }
}

const cents = (n: number) => Math.round(n * 100);
const fraction = (offCents: number, priceCents: number) =>
  priceCents ? Math.min(1, Math.round((offCents / priceCents) * 10000) / 10000) : 0;
/** Database formula for one row, in cents */
const netCents = (priceCents: number, qty: number, discount: number) =>
  Math.round(priceCents * qty * (1 - discount));

interface Base {
  key: string;
  item: PricingProduct;
  size: string | null;
  qty: number;
  priceC: number;
  manual?: number;
}

type Piece = { i: number; qty: number; offC: number; promo?: PricingPromo; gift?: boolean };

const MAX_STATES = 30000;
const MAX_OPERATIONS = 250000;
const MAX_GROUP_UNITS = 100;

export function quote(
  products: PricingProduct[],
  collections: PricingCollection[],
  promos: PricingPromo[],
  cart: CartLine[],
  channel: "online" | "pos",
): Quote {
  const byId = new Map(products.map((p) => [p.id, p]));
  const keyOf = (id: string, size: string | null) => `${id}\u0000${size ?? ""}`;
  const requested = new Map<string, number>();

  const base: Base[] = cart.map((l) => {
    const item = byId.get(l.product_id);
    const size = l.size ?? null;
    if (!item || !item.stock.has(size)) throw new PricingError("product_unavailable");
    const key = keyOf(item.id, size);
    if (!Number.isSafeInteger(l.qty) || l.qty < 1 || l.qty > 100 || requested.has(key))
      throw new PricingError("bad_quantity");
    if (l.qty > (item.stock.get(size) ?? 0)) throw new PricingError("out_of_stock");
    requested.set(key, l.qty);
    const row: Base = { key, item, size, qty: l.qty, priceC: cents(item.price) };
    if (l.manual != null && l.manual !== 0) {
      if (channel !== "pos" || !Number.isFinite(l.manual) || l.manual < 0 || l.manual > 100)
        throw new PricingError("bad_discount");
      row.manual = l.manual;
    }
    return row;
  });

  const offers = promos
    .map((p) => ({
      p,
      ids: base.flatMap((r, i) => (!r.manual && applies(p, r.item, collections) ? [i] : [])),
    }))
    .filter(
      ({ p, ids }) =>
        ids.length &&
        (p.kind !== "minimum" ||
          ids.reduce((sum, i) => sum + base[i].priceC * base[i].qty, 0) >= cents(p.minimum)),
    );

  // Best single-unit discount for each line (percent, fixed, minimum-spend)
  const singles = base.map((r, i) => {
    let best = 0;
    let offer: PricingPromo | undefined;
    for (const { p, ids } of offers) {
      if (!ids.includes(i) || !["percent", "minimum", "fixed"].includes(p.kind)) continue;
      const off = Math.min(r.priceC, p.kind === "fixed" ? cents(p.value) : Math.round((r.priceC * p.value) / 100));
      if (off > best) {
        best = off;
        offer = p;
      }
    }
    return { best, offer };
  });

  // Bundle and second-item offers compete for units; gifts are added on top (below)
  const groups = offers.filter(({ p }) => ["bundle", "second"].includes(p.kind));
  const giftOffers = offers.filter(({ p }) => p.kind === "gift");

  type Plan = { saving: number; pieces: Piece[] };

  function singlesPlan(q: number[]): Plan {
    const plan: Plan = { saving: 0, pieces: [] };
    q.forEach((n, i) => {
      if (!n) return;
      const { best, offer } = singles[i];
      plan.saving += best * n;
      plan.pieces.push({ i, qty: n, offC: best, promo: offer });
    });
    return plan;
  }

  // Exhaustive search over which units go into which group offer; the rest
  // get their best single discount. Memoised on remaining quantities.
  const memo = new Map<string, Plan>();
  let operations = 0;
  function solve(q: number[]): Plan {
    const memoKey = JSON.stringify(q);
    const cached = memo.get(memoKey);
    if (cached) return cached;
    if (memo.size > MAX_STATES) throw new PricingError("complex");
    let result = singlesPlan(q);
    for (const { p, ids } of groups) {
      const count = p.kind === "second" ? 2 : p.buy + p.free;
      if (count <= 0 || ids.reduce((a, i) => a + q[i], 0) < count) continue;
      const sorted = ids.filter((i) => q[i]).sort((a, b) => base[a].priceC - base[b].priceC);
      const remaining = q.slice();
      const choose = (pos: number, left: number) => {
        if (++operations > MAX_OPERATIONS) throw new PricingError("complex");
        if (left) {
          if (pos === sorted.length) return;
          const i = sorted[pos];
          for (let n = Math.min(left, q[i]); n >= 0; n--) {
            remaining[i] = q[i] - n;
            choose(pos + 1, left - n);
          }
          remaining[i] = q[i];
          return;
        }
        // Cheapest units in the group get the discount
        let free = p.kind === "second" ? 1 : p.free;
        let saving = 0;
        const pieces: Piece[] = [];
        for (const i of sorted) {
          const n = q[i] - remaining[i];
          if (!n) continue;
          const discounted = Math.min(free, n);
          free -= discounted;
          const unitOff = Math.round(base[i].priceC * (p.kind === "second" ? p.value / 100 : 1));
          if (discounted) {
            saving += unitOff * discounted;
            pieces.push({ i, qty: discounted, offC: unitOff, promo: p });
          }
          if (n - discounted) pieces.push({ i, qty: n - discounted, offC: 0, promo: p });
        }
        const next = solve(remaining.slice());
        if (saving + next.saving > result.saving)
          result = { saving: saving + next.saving, pieces: [...pieces, ...next.pieces] };
      };
      choose(0, count);
    }
    memo.set(memoKey, result);
    return result;
  }

  // Manual-discount lines stay out of the search; they are added below
  const q = base.map((r) => (r.manual ? 0 : r.qty));
  let simplified = false;
  let plan: Plan;
  if (groups.length && q.reduce((a, n) => a + n, 0) > MAX_GROUP_UNITS) {
    plan = singlesPlan(q);
    simplified = true;
  } else {
    try {
      plan = solve(q);
    } catch (e) {
      if (!(e instanceof PricingError) || e.message !== "complex") throw e;
      plan = singlesPlan(q);
      simplified = true;
    }
  }

  // Manual-discount lines are priced as entered and never take a promotion
  const pieces: Piece[] = [...plan.pieces];

  // Gifts: one per promotion per receipt when the basket has an eligible item.
  // They stack with other discounts and need free stock of the gift itself.
  const giftsTaken = new Map<string, number>();
  for (const { p } of giftOffers) {
    if (!p.gift_product_id) continue;
    const item = byId.get(p.gift_product_id);
    const key = keyOf(p.gift_product_id, p.gift_size);
    const stock = item?.stock.get(p.gift_size ?? null) ?? 0;
    const taken = (requested.get(key) ?? 0) + (giftsTaken.get(key) ?? 0);
    if (!item || stock <= taken) continue;
    giftsTaken.set(key, (giftsTaken.get(key) ?? 0) + 1);
    pieces.push({ i: -1, qty: 1, offC: cents(item.price), promo: p, gift: true });
  }
  base.forEach((r, i) => {
    if (r.manual) pieces.push({ i, qty: r.qty, offC: Math.round((r.priceC * r.manual) / 100) });
  });

  // Turn pieces into rows; merge identical ones (same variant, promotion and discount)
  const rows: PricedRow[] = [];
  for (const piece of pieces) {
    const gift = !!piece.gift;
    const item = gift ? byId.get(piece.promo!.gift_product_id!)! : base[piece.i].item;
    const size = gift ? piece.promo!.gift_size ?? null : base[piece.i].size;
    const priceC = cents(item.price);
    const discount = gift ? 1 : piece.i >= 0 && base[piece.i].manual
      ? Math.round(base[piece.i].manual! * 100) / 10000
      : fraction(piece.offC, priceC);
    const promo = piece.promo && (discount > 0 || !gift) ? piece.promo : undefined;
    const same = rows.find(
      (r) => r.product_id === item.id && r.size === size && r.discount === discount &&
        r.promo_id === (promo?.id ?? null) && r.gift === gift,
    );
    if (same) {
      same.qty += piece.qty;
      continue;
    }
    rows.push({
      product_id: item.id,
      size,
      name: [item.name, size].filter(Boolean).join(" · "),
      qty: piece.qty,
      unit_price: item.price,
      unit_cost: item.cost,
      discount,
      promo_id: promo?.id ?? null,
      promo_name: promo?.name ?? null,
      gift,
      manual: piece.i >= 0 && !gift && !!base[piece.i].manual,
      net: 0,
    });
  }
  // Stable order: cart order first, gifts last
  const order = new Map(base.map((r, i) => [r.key, i]));
  rows.sort((a, b) =>
    Number(a.gift) - Number(b.gift) ||
    (order.get(keyOf(a.product_id, a.size)) ?? 999) - (order.get(keyOf(b.product_id, b.size)) ?? 999) ||
    b.discount - a.discount,
  );

  let grossC = 0;
  let totalC = 0;
  let costC = 0;
  for (const r of rows) {
    const priceC = cents(r.unit_price);
    const net = netCents(priceC, r.qty, r.discount);
    r.net = net / 100;
    grossC += priceC * r.qty;
    totalC += net;
    costC += cents(r.unit_cost) * r.qty;
  }
  return {
    rows,
    gross: grossC / 100,
    total: totalC / 100,
    savings: (grossC - totalC) / 100,
    profit: (totalC - costC) / 100,
    simplified,
  };
}

/** Short label for a promotion badge, e.g. "−15%", "2+1", "Подарок" */
export function promoBadge(p: Pick<PricingPromo, "kind" | "value" | "buy" | "free">, ky: boolean, currency = "") {
  switch (p.kind) {
    case "percent":
    case "minimum":
      return `−${Number(p.value)}%`;
    case "fixed":
      return `−${Number(p.value).toLocaleString("ru-RU")}${currency ? " " + currency : ""}`;
    case "bundle":
      return `${p.buy}+${p.free}`;
    case "second":
      return ky ? `2-си −${Number(p.value)}%` : `2-й −${Number(p.value)}%`;
    case "gift":
      return ky ? "Белек" : "Подарок";
  }
}
