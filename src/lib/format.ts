export function money(n: number | null | undefined, currency = "сом") {
  const v = Math.round(Number(n ?? 0) * 100) / 100;
  const s = v.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
  return currency ? `${s} ${currency}` : s;
}

export function num(n: number | null | undefined) {
  return Number(n ?? 0).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
}

export function today() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function fmtDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

export function monthKey(iso: string) {
  return iso.slice(0, 7);
}

/** Supabase error → translation key when we raised a known code, otherwise the raw message */
export function errKey(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  const known = ["slug_taken", "slug_reserved", "shop_limit", "user_not_found", "forbidden", "order_closed",
    "product_unavailable", "name_phone_required", "product_deleted", "shop_not_found"];
  for (const k of known) if (msg.includes(k)) return `err.${k}`;
  if (msg.includes("out_of_stock")) return "err.out_of_stock";
  if (msg.includes("violates foreign key") && msg.includes("products")) return "err.product_in_use";
  if (msg.includes("products_shop_name_uq")) return "err.product_exists";
  if (msg.includes("Invalid login")) return "err.bad_login";
  if (msg.includes("already registered")) return "err.already_registered";
  if (msg.includes("Email not confirmed")) return "err.email_not_confirmed";
  return msg;
}
