import { test } from "node:test";
import { strict as assert } from "node:assert";
import { quote } from "../src/app/admin/phase-one/pricing";
import { seed } from "../src/app/admin/phase-one/seed";
import { transact } from "../src/app/admin/phase-one/transactions";
import type { Promo, State, Line } from "../src/app/admin/phase-one/model";

const now = "2026-10-08T12:00";
const shoes = { variant: "v000", qty: 1 };
function order(state: State, cart: Line[]) {
  return transact(
    state,
    {
      action: "checkout",
      cart,
      channel: "online",
      customer: "demo",
      expected: JSON.stringify(quote(state, cart, "online", now)),
    },
    now,
  );
}
function shop(...promos: Partial<Promo>[]) {
  const state = seed();
  state.promos = promos.map((p, i) => ({
    ...state.promos[0],
    scope: "all",
    id: String(i),
    ...p,
  }));
  return state;
}
test("best saving wins including split bundle and fixed discount on remaining units", () => {
  const data = shop(
    { kind: "bundle" },
    { kind: "fixed", value: 500 },
    { kind: "percent", value: 20 },
  );
  const q = quote(data, [{ ...shoes, qty: 4 }], "pos", now);
  assert.equal(q.savings, 4800 + 960);
  assert.equal(q.total, 13440);
  assert.equal(quote(data, [{ ...shoes, manual: 5 }], "pos", now).savings, 240);
  assert.throws(() => quote(data, [{ ...shoes, manual: 5 }], "online", now));
});
test("second item discount uses cheaper unit, minimum and category scopes", () => {
  const data = shop({ kind: "second", value: 50 });
  const bag = { variant: "v200", qty: 1 };
  assert.equal(quote(data, [shoes, bag], "online", now).savings, 1600);
  const min = shop({ kind: "minimum", minimum: 5000, value: 12 });
  assert.equal(quote(min, [shoes], "pos", now).savings, 0);
  assert.equal(quote(min, [shoes, bag], "pos", now).savings, 960);
  assert.equal(
    quote(
      shop({ scope: "category", targets: ["Обувь"] }),
      [shoes, bag],
      "online",
      now,
    ).savings,
    720,
  );
});
test("scheduling, channel and usage cap include reservations and release cancellations", () => {
  const data = shop({ start: now, end: now, channel: "online", limit: 1 });
  assert.equal(quote(data, [shoes], "pos", now).savings, 0);
  assert.equal(quote(data, [shoes], "online", "2026-10-08T12:01").savings, 0);
  const held = order(data, [shoes]);
  assert.equal(held.tickets[0].total, 4080);
  assert.equal(quote(held, [shoes], "online", now).savings, 0);
  const released = transact(
    held,
    { action: "cancel", id: held.tickets[0].id },
    now,
  );
  assert.equal(quote(released, [shoes], "online", now).savings, 720);
  assert.equal(released.products[0].variants[0].stock, 12);
});
test("gifts reserve stock once, snapshots survive edits, completing never decrements twice", () => {
  const data = shop({ kind: "gift", gift: "v100" });
  const held = order(data, [{ ...shoes, qty: 2 }]);
  assert.equal(held.products[1].variants[0].stock, 11);
  assert.equal(held.tickets[0].profit, 2 * (4800 - 2700) - 660);
  const changed = transact(
    held,
    { action: "save", patch: { promos: [] } },
    now,
  );
  const complete = transact(
    changed,
    { action: "complete", id: held.tickets[0].id },
    now,
  );
  assert.equal(complete.products[1].variants[0].stock, 11);
  assert.equal(complete.tickets[0].savings, 1200);
  assert.throws(() =>
    transact(complete, { action: "cancel", id: held.tickets[0].id }, now),
  );
});
test("sold out, excessive quantity, repeated lines and stale totals cannot check out", () => {
  const state = seed();
  assert.throws(() => order(state, [{ variant: "v012", qty: 1 }]));
  assert.throws(() => order(state, [{ ...shoes, qty: 13 }]));
  assert.throws(() => order(state, [shoes, shoes]));
  assert.throws(() =>
    transact(
      state,
      {
        action: "checkout",
        cart: [shoes],
        channel: "pos",
        expected: "{}",
        customer: "",
      },
      now,
    ),
  );
});
