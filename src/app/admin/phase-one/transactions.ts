import type { State, Channel, Line, Ticket } from "./model";
import { quote } from "./pricing";
import { seed } from "./seed";

const check = (ok: unknown, msg = "invalid") => {
  if (!ok) throw Error(msg);
};
function valid(state: State) {
  const { products, promos, profile, collections } = state;
  const variants = products.flatMap((p) => p.variants);
  for (const list of [products, promos, collections, variants]) {
    check(
      new Set(list.map((r) => r.id)).size === list.length &&
        list.every((r) => typeof r.id === "string" && r.id),
    );
  }
  const has = (id: string) => variants.some((v) => v.id === id);
  const amount = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1e10;
  for (const p of products) {
    check(
      p.name.trim() && amount(p.cost) && amount(p.price) && p.variants.length,
    );
    check(
      new Set(p.variants.map((v) => JSON.stringify([v.color, v.size]))).size ===
        p.variants.length,
    );
    for (const v of p.variants)
      check(Number.isSafeInteger(v.stock) && v.stock >= 0);
  }
  for (const t of state.tickets)
    if (t.status === "pending")
      check(
        t.lines.every((l) => has(l.variant)),
        "reserved",
      );
  for (const c of collections)
    check(
      c.name.trim() &&
        c.products.every((id) => products.some((p) => p.id === id)),
    );
  for (const p of promos) {
    check(
      p.name.trim() &&
        ["percent", "fixed", "minimum", "bundle", "second", "gift"].includes(
          p.kind,
        ),
    );
    check(!p.start || !p.end || p.start <= p.end);
    check(Number.isInteger(p.limit) && p.limit >= 0);
    if (p.kind === "bundle")
      check([p.buy, p.free].every((n) => Number.isInteger(n) && n > 0));
    else if (p.kind === "gift") check(has(p.gift));
    else
      check(
        amount(p.value) &&
          p.value > 0 &&
          (p.kind === "fixed" || p.value <= 100),
      );
    if (p.kind === "minimum") check(amount(p.minimum));
  }
  check(
    profile.name.trim() &&
      profile.hours.length === 7 &&
      Object.values(profile.socials).every(
        (v) => !v || v.startsWith("https://"),
      ),
  );
}
type Command =
  | {
      action: "checkout";
      cart: Line[];
      channel: Channel;
      expected: string;
      customer: string;
    }
  | { action: "complete" | "cancel"; id: string }
  | { action: "reset" }
  | { action: "save"; patch: Partial<Omit<State, "tickets">> };
export function transact(previous: State, cmd: Command, now: string) {
  const data = structuredClone(previous);
  function stock(lines: Line[], sign: number) {
    for (const l of lines) {
      const variant = data.products
        .flatMap((p) => p.variants)
        .find((v) => v.id === l.variant);
      if (!variant || variant.stock + l.qty * sign < 0) throw Error("stock");
      variant.stock += sign * l.qty;
    }
  }
  switch (cmd.action) {
    case "reset":
      return seed();
    case "save":
      for (const key of Object.keys(cmd.patch))
        check(["profile", "products", "promos", "collections"].includes(key));
      Object.assign(data, cmd.patch);
      break;
    case "checkout": {
      check(cmd.cart.length && ["pos", "online"].includes(cmd.channel));
      const result = quote(data, cmd.cart, cmd.channel, now);
      check(JSON.stringify(result) === cmd.expected, "changed");
      stock(result.lines, -1);
      const ticket: Ticket = {
        ...result,
        id: crypto.randomUUID(),
        customer: String(cmd.customer || "").slice(0, 120),
        channel: cmd.channel,
        status: cmd.channel === "pos" ? "completed" : "pending",
        date: now,
      };
      data.tickets.unshift(ticket);
      break;
    }
    case "complete":
    case "cancel": {
      const t = data.tickets.find((t) => t.id === cmd.id);
      if (!t || t.status !== "pending") throw Error("changed");
      if (cmd.action === "cancel") stock(t.lines, 1);
      t.status = cmd.action === "cancel" ? "cancelled" : "completed";
      break;
    }
    default:
      throw Error("invalid");
  }
  valid(data);
  return data;
}
