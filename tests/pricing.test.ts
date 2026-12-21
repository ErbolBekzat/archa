import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  isLive,
  quote,
  type CartLine,
  type PricingCollection,
  type PricingProduct,
  type PricingPromo,
} from "../src/lib/pricing";

// Same sample shop as the Phase 1 prototype
const item = (id: string, name: string, category: string, price: number, cost: number, stock = 12): PricingProduct => ({
  id, name, category, price, cost, stock: new Map([[null, stock]]),
});
const products = [
  item("shoe", "Кроссовки", "Обувь", 4800, 2700),
  item("tee", "Футболка", "Одежда", 1200, 660, 200),
  item("bag", "Сумка", "Аксессуары", 3200, 2100),
  item("watch", "Часы", "Аксессуары", 2700, 1300),
];
const collections: PricingCollection[] = [{ id: "city", products: ["shoe", "bag", "watch"] }];
const promo = (p: Partial<PricingPromo>, i = 0): PricingPromo => ({
  id: "p" + i, name: "Promo " + i, kind: "percent", value: 15, buy: 2, free: 1, minimum: 0,
  gift_product_id: null, gift_size: null, scope: "all", targets: [], ...p,
});
const shoes = (qty = 1): CartLine => ({ product_id: "shoe", size: null, qty });
const bag: CartLine = { product_id: "bag", size: null, qty: 1 };
const price = (promos: PricingPromo[], cart: CartLine[], channel: "online" | "pos" = "online") =>
  quote(products, collections, promos, cart, channel);

/** Database formula: revenue = round(qty × price × (1 − discount), 2) */
function dbTotal(rows: { qty: number; unit_price: number; discount: number }[]) {
  return rows.reduce((sum, r) => sum + Math.round(r.qty * r.unit_price * (1 - r.discount) * 100), 0) / 100;
}

test("best saving wins: bundle on some units, best single discount on the rest", () => {
  const promos = [promo({ kind: "bundle" }, 0), promo({ kind: "fixed", value: 500 }, 1), promo({ kind: "percent", value: 20 }, 2)];
  const q = price(promos, [shoes(4)], "pos");
  assert.equal(q.savings, 4800 + 960);
  assert.equal(q.total, 13440);
  // every stored row has one discount; the free unit is its own row
  assert.deepEqual(
    q.rows.map((r) => [r.qty, r.discount, r.promo_id]).sort(),
    [[1, 0.2, "p2"], [1, 1, "p0"], [2, 0, "p0"]].sort(),
  );
  assert.equal(dbTotal(q.rows), q.total);
});

test("second item, minimum spend, category and collection scopes", () => {
  assert.equal(price([promo({ kind: "second", value: 50 })], [shoes(), bag]).savings, 1600);
  const min = [promo({ kind: "minimum", minimum: 5000, value: 12 })];
  assert.equal(price(min, [shoes()]).savings, 0);
  assert.equal(price(min, [shoes(), bag]).savings, 960);
  assert.equal(price([promo({ scope: "category", targets: ["Обувь"] })], [shoes(), bag]).savings, 720);
  assert.equal(price([promo({ scope: "collection", targets: ["city"] })], [shoes(), { product_id: "tee", size: null, qty: 1 }]).savings, 720);
});

test("fixed amounts are stored as 4-decimal fractions and totals match the database", () => {
  const q = price([promo({ kind: "fixed", value: 500 })], [shoes(3)]);
  assert.equal(q.rows[0].discount, 0.1042);
  assert.equal(q.total, dbTotal(q.rows));
  assert.equal(q.total, 12899.52);
});

test("gift adds a free row, reduces profit by its cost, needs gift stock", () => {
  const gift = promo({ kind: "gift", gift_product_id: "tee" });
  const q = price([gift], [shoes(2)]);
  const row = q.rows.find((r) => r.gift)!;
  assert.equal(row.product_id, "tee");
  assert.equal(row.discount, 1);
  assert.equal(row.net, 0);
  assert.equal(q.savings, 1200);
  assert.equal(q.profit, 2 * (4800 - 2700) - 660);
  // stacks with an item discount instead of competing with it
  const both = price([gift, promo({ value: 15 }, 1)], [shoes(1)]);
  assert.equal(both.savings, 720 + 1200);
  assert.equal(both.rows.filter((r) => r.gift).length, 1);
  // one gift per receipt, whatever the quantity
  assert.equal(price([gift], [shoes(5)]).rows.filter((r) => r.gift).length, 1);
  // not when nothing eligible is in the basket
  assert.equal(price([{ ...gift, scope: "category", targets: ["Обувь"] }], [bag]).rows.some((r) => r.gift), false);
  const noStock = [{ ...products[0] }, { ...products[1], stock: new Map([[null, 0]]) }];
  assert.equal(quote(noStock, [], [gift], [shoes()], "online").rows.some((r) => r.gift), false);
});

test("manual discount at the till replaces promotions; not allowed online", () => {
  const q = price([promo({ value: 20 })], [{ ...shoes(), manual: 5 }], "pos");
  assert.equal(q.savings, 240);
  assert.equal(q.rows[0].promo_id, null);
  assert.equal(q.rows[0].manual, true);
  assert.throws(() => price([], [{ ...shoes(), manual: 5 }], "online"));
});

test("large baskets fall back to simple discounts instead of refusing the sale", () => {
  const q = price([promo({ kind: "bundle" }), promo({ value: 10 }, 1)], [{ product_id: "tee", size: null, qty: 100 }, shoes(2)]);
  assert.equal(q.simplified, true);
  assert.equal(q.savings, Math.round(102 * 0) + 100 * 120 + 2 * 480);
});

test("stock, quantity and duplicate lines are checked", () => {
  assert.throws(() => price([], [shoes(13)]), /out_of_stock/);
  assert.throws(() => price([], [shoes(), shoes()]), /bad_quantity/);
  assert.throws(() => price([], [{ product_id: "nope", size: null, qty: 1 }]), /product_unavailable/);
  assert.throws(() => price([], [{ product_id: "shoe", size: "40", qty: 1 }]), /product_unavailable/);
});

test("variants by colour and size are priced per variant", () => {
  const sized: PricingProduct = { ...products[0], stock: new Map([["Red · 40", 2], ["Red · 41", 1]]) };
  const q = quote([sized], [], [promo({ kind: "bundle", buy: 1, free: 1 })],
    [{ product_id: "shoe", size: "Red · 40", qty: 1 }, { product_id: "shoe", size: "Red · 41", qty: 1 }], "online");
  assert.equal(q.savings, 4800);
  assert.throws(() => quote([sized], [], [], [{ product_id: "shoe", size: "Red · 41", qty: 2 }], "online"), /out_of_stock/);
});

test("isLive: switch, dates, channel and usage limit", () => {
  const base = { enabled: true, starts_at: "2026-10-08T06:00:00Z", ends_at: "2026-10-08T06:00:59Z", channel: "online" as const, usage_limit: 1 };
  const now = Date.parse("2026-10-08T06:00:30Z");
  assert.equal(isLive(base, "online", now, 0), true);
  assert.equal(isLive(base, "pos", now, 0), false);
  assert.equal(isLive(base, "online", now, 1), false);
  assert.equal(isLive(base, "online", Date.parse("2026-10-08T06:01:00Z"), 0), false);
  assert.equal(isLive({ ...base, enabled: false }, "online", now, 0), false);
  assert.equal(isLive({ ...base, starts_at: null, ends_at: null, usage_limit: 0 }, "online", now, 99), true);
});
