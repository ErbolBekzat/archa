import type { State, Item, Channel, Line, Priced, Promo, Quote } from "./model";
export const bishkek = () =>
  new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 16);
export const uses = (p: Promo, data: State) =>
  data.tickets.filter(
    (t) => t.status !== "cancelled" && t.lines.some((l) => l.promo === p.id),
  ).length;
export function active(p: Promo, data: State, channel: Channel, now: string) {
  return (
    p.enabled &&
    (!p.start || p.start <= now) &&
    (!p.end || p.end >= now) &&
    (p.channel === "both" || p.channel === channel) &&
    (!p.limit || uses(p, data) < p.limit)
  );
}
export function applies(p: Promo, item: Item, data: State) {
  switch (p.scope) {
    case "all":
      return true;
    case "products":
      return p.targets.includes(item.id);
    case "category":
      return p.targets.includes(item.category);
    case "collection":
      return data.collections.some(
        (c) => p.targets.includes(c.id) && c.products.includes(item.id),
      );
  }
}
const cents = (n: number) => Math.round(n * 100);
export function quote(
  data: State,
  cart: Line[],
  channel: Channel,
  now: string,
): Quote {
  const variants = new Map(
    data.products.flatMap((item) =>
      item.variants.map((v) => [v.id, { v, item }] as const),
    ),
  );
  const requested = new Map<string, number>();
  function line(id: string, qty: number): Priced {
    const pair = variants.get(id);
    if (!pair) throw Error("stock");
    const { v, item } = pair;
    return {
      variant: id,
      qty,
      name: [item.name, v.color, v.size].filter(Boolean).join(" · "),
      product: item.id,
      price: item.price,
      cost: item.cost,
      discount: 0,
    };
  }
  const base = cart.map((l) => {
    const row = line(l.variant, l.qty);
    if (
      !Number.isSafeInteger(l.qty) ||
      l.qty < 1 ||
      requested.has(l.variant) ||
      l.qty > variants.get(l.variant)!.v.stock
    )
      throw Error("stock");
    requested.set(l.variant, l.qty);
    if (l.manual != null && l.manual !== 0) {
      if (
        channel !== "pos" ||
        !Number.isFinite(l.manual) ||
        l.manual < 0 ||
        l.manual > 100
      )
        throw Error("discount");
      row.manual = l.manual;
      row.discount =
        Math.round((cents(row.price) * l.qty * l.manual) / 100) / 100;
    }
    return row;
  });
  const offers = data.promos
    .filter((p) => active(p, data, channel, now))
    .map((p) => {
      const ids = base.flatMap((r, i) =>
        !r.manual && applies(p, variants.get(r.variant)!.item, data) ? [i] : [],
      );
      return { p, ids };
    })
    .filter(
      ({ p, ids }) =>
        ids.length &&
        (p.kind !== "minimum" ||
          ids.reduce((sum, i) => sum + cents(base[i].price) * base[i].qty, 0) >=
            cents(p.minimum)),
    );
  const singles = base.map((r, i) => {
    let best = 0,
      offer: Promo | undefined;
    for (const { p, ids } of offers) {
      if (!ids.includes(i) || !["percent", "minimum", "fixed"].includes(p.kind))
        continue;
      const off = Math.min(
        cents(r.price),
        p.kind === "fixed"
          ? cents(p.value)
          : Math.round((cents(r.price) * p.value) / 100),
      );
      if (off > best) {
        best = off;
        offer = p;
      }
    }
    return { best, offer };
  });
  const groups = offers.filter(({ p }) =>
    ["bundle", "second", "gift"].includes(p.kind),
  );
  type Plan = { saving: number; lines: Priced[] };
  const memo = new Map<string, Plan>();
  function priced(i: number, qty: number, p?: Promo, discount = 0) {
    const r = base[i];
    return {
      ...r,
      qty,
      discount: r.manual ? r.discount : discount / 100,
      promo: p?.id,
      promoName: p?.name,
    };
  }
  // Compare every eligible group against the best independent unit prices.
  // Quantities, not individual units, identify equivalent remaining baskets.
  let operations = 0;
  function solve(q: number[], gifts: string[]): Plan {
    const key = JSON.stringify([q, gifts]);
    const cached = memo.get(key);
    if (cached) return cached;
    if (memo.size > 30000) throw Error("complex");
    let result: Plan = { saving: 0, lines: [] };
    q.forEach((n, i) => {
      if (!n) return;
      const { best, offer } = singles[i];
      result.saving += best * n;
      result.lines.push(priced(i, n, offer, best * n));
    });
    for (const { p, ids } of groups) {
      const gift = p.kind === "gift";
      if (gift) {
        const stock = variants.get(p.gift)?.v.stock ?? 0;
        const used = gifts.filter((id) =>
          groups.some((g) => g.p.id === id && g.p.gift === p.gift),
        ).length;
        if (
          gifts.includes(p.id) ||
          stock <= (requested.get(p.gift) ?? 0) + used
        )
          continue;
      }
      const count = gift ? 1 : p.kind === "second" ? 2 : p.buy + p.free;
      if (count <= 0 || ids.reduce((a, i) => a + q[i], 0) < count) continue;
      const sorted = ids
        .filter((i) => q[i])
        .sort((a, b) => base[a].price - base[b].price);
      const remaining = q.slice();
      function choose(pos: number, left: number) {
        if (++operations > 250000) throw Error("complex");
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
        let free = gift ? 0 : p.kind === "second" ? 1 : p.free;
        let saving = 0;
        const lines: Priced[] = [];
        for (const i of sorted) {
          const n = q[i] - remaining[i];
          if (!n) continue;
          const discounted = Math.min(free, n);
          free -= discounted;
          const off =
            Math.round(
              cents(base[i].price) * (p.kind === "second" ? p.value / 100 : 1),
            ) * discounted;
          saving += off;
          lines.push(priced(i, n, p, off));
        }
        if (gift) {
          const extra = line(p.gift, 1);
          saving += cents(extra.price);
          lines.push({
            ...extra,
            gift: true,
            discount: extra.price,
            promo: p.id,
            promoName: p.name,
          });
        }
        const next = solve(
          remaining.slice(),
          gift ? [...gifts, p.id].sort() : gifts,
        );
        if (saving + next.saving > result.saving)
          result = {
            saving: saving + next.saving,
            lines: [...lines, ...next.lines],
          };
      }
      choose(0, count);
    }
    memo.set(key, result);
    return result;
  }
  if (groups.length && base.reduce((a, r) => a + r.qty, 0) > 100)
    throw Error("complex");
  const lines = solve(
    base.map((r) => r.qty),
    [],
  ).lines;
  const savings = lines.reduce((a, l) => a + cents(l.discount), 0);
  const total = lines.reduce((a, l) => a + cents(l.price) * l.qty, 0) - savings;
  return {
    lines,
    savings: savings / 100,
    total: total / 100,
    profit:
      (total - lines.reduce((a, l) => a + cents(l.cost) * l.qty, 0)) / 100,
  };
}
