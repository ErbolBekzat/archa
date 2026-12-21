"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Minus, Plus, Search, ShoppingBag, Trash2 } from "lucide-react";
import { photoUrl, supabase } from "@/lib/supabase";
import { LangSwitch, useT } from "@/lib/i18n";
import { errKey, money } from "@/lib/format";
import type { Catalog, CatalogProduct } from "@/lib/types";
import { Button, ErrorText, Field, Input, Modal, Textarea } from "@/components/ui";

type CartItem = { product_id: string; size: string | null; qty: number };
type Channel = "form" | "whatsapp" | "telegram";

function Photo({ p, className = "" }: { p: CatalogProduct; className?: string }) {
  if (!p.photos[0]) return <div className={`flex items-center justify-center bg-stone-100 text-stone-300 ${className}`}><ShoppingBag className="h-10 w-10" /></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={photoUrl(p.photos[0])} alt={p.name} loading="lazy" className={`object-cover ${className}`} />;
}

export function CatalogView({ data }: { data: Catalog }) {
  const { t } = useT();
  const { shop, products } = data;
  const cur = shop.currency;
  const storeKey = `archa.cart.${shop.slug}`;
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<CatalogProduct | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [size, setSize] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    try { setCart(JSON.parse(localStorage.getItem(storeKey) ?? "[]")); } catch {}
  }, [storeKey]);
  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify(cart)); } catch {}
  }, [cart, storeKey]);

  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))] as string[], [products]);
  const list = products.filter((p) => (!cat || p.category === cat) && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
  const items = cart.filter((i) => byId[i.product_id]);
  const count = items.reduce((a, i) => a + i.qty, 0);
  const total = items.reduce((a, i) => a + i.qty * byId[i.product_id].price, 0);

  function show(p: CatalogProduct) {
    setOpen(p); setPhotoIdx(0); setSize("");
  }

  function add() {
    if (!open) return;
    if (open.sizes.length && !size) return;
    const s = open.sizes.length ? size : null;
    setCart((c) => {
      const i = c.findIndex((x) => x.product_id === open.id && x.size === s);
      if (i >= 0) return c.map((x, j) => (j === i ? { ...x, qty: Math.min(x.qty + 1, 20) } : x));
      return [...c, { product_id: open.id, size: s, qty: 1 }];
    });
    setOpen(null);
    setCartOpen(true);
    setDone("");
  }

  function changeQty(idx: number, d: number) {
    setCart((c) => c.map((x, j) => (j === idx ? { ...x, qty: Math.min(Math.max(x.qty + d, 1), 20) } : x)));
  }

  function orderText(number: number) {
    const lines = items.map((i) => {
      const p = byId[i.product_id];
      return `• ${p.name}${i.size ? ` (${i.size})` : ""} × ${i.qty} — ${money(p.price * i.qty, cur)}`;
    });
    return [t("c.msg_hello", { n: number }), ...lines, `${t("c.msg_total")}: ${money(total, cur)}`, "", `${name}, ${phone}`, comment].filter((x, i, a) => x !== "" || i < a.length - 1).join("\n").trim();
  }

  async function submit(channel: Channel, e?: FormEvent) {
    e?.preventDefault();
    if (!name.trim() || phone.trim().length < 5) { setError(t("err.name_phone_required")); return; }
    setBusy(true); setError("");
    const { data: res, error } = await supabase.rpc("place_order", {
      p_slug: shop.slug, p_name: name, p_phone: phone, p_comment: comment, p_channel: channel,
      p_items: items.map((i) => ({ product_id: i.product_id, size: i.size, qty: i.qty })),
    });
    setBusy(false);
    if (error) { setError(t(errKey(error))); return; }
    const number = (res as { number: number }).number;
    const text = orderText(number);
    setCart([]);
    setComment("");
    if (channel === "whatsapp" && shop.whatsapp) {
      setDone(t("c.sent", { n: number }));
      window.location.assign(`https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(text)}`);
    } else if (channel === "telegram" && shop.telegram) {
      try { await navigator.clipboard.writeText(text); } catch {}
      setDone(`${t("c.sent", { n: number })} ${t("c.tg_copied")}`);
      window.location.assign(`https://t.me/${shop.telegram}`);
    } else {
      setDone(t("c.sent", { n: number }));
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">{shop.name}</h1>
          </div>
          <div className="flex items-center gap-2">
            <LangSwitch />
            <button type="button" onClick={() => setCartOpen(true)} aria-label={t("c.cart")}
              className="relative rounded-full bg-emerald-800 p-2.5 text-white hover:bg-emerald-900">
              <ShoppingBag className="h-5 w-5" />
              {count > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-amber-400 px-1 text-center text-xs font-semibold text-stone-900">{count}</span>}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-4">
        {shop.description && <p className="mb-4 max-w-2xl whitespace-pre-line text-sm text-stone-600">{shop.description}</p>}
        {done && !cartOpen && <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{done}</p>}

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input className="pl-9" placeholder={t("c.search")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {categories.length > 0 && (
            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {["", ...categories].map((c) => (
                <button key={c || "all"} type="button" onClick={() => setCat(c)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${cat === c ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"}`}>
                  {c || t("a.all")}
                </button>
              ))}
            </div>
          )}
        </div>

        {list.length === 0 && <p className="py-16 text-center text-stone-400">{t("c.empty_catalog")}</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((p) => (
            <button key={p.id} type="button" onClick={() => show(p)} className="group text-left">
              <div className="relative overflow-hidden rounded-xl">
                <Photo p={p} className={`aspect-square w-full transition-transform group-hover:scale-[1.02] ${p.in_stock ? "" : "opacity-50"}`} />
                {!p.in_stock && <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-xs text-stone-600">{t("c.out_of_stock")}</span>}
              </div>
              <div className="mt-2 line-clamp-2 text-sm text-stone-800">{p.name}</div>
              <div className="font-semibold">{money(p.price, cur)}</div>
            </button>
          ))}
        </div>
        <p className="mt-16 text-center text-xs text-stone-400"><Link href="/" className="hover:underline">{t("c.powered")}</Link></p>
      </main>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ""} wide>
        {open && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              {open.photos.length ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl(open.photos[photoIdx] ?? open.photos[0])} alt={open.name} className="aspect-square w-full rounded-xl object-cover" />
              ) : <Photo p={open} className="aspect-square w-full rounded-xl" />}
              {open.photos.length > 1 && (
                <div className="mt-2 flex gap-2 overflow-x-auto">
                  {open.photos.map((ph, i) => (
                    <button key={ph} type="button" onClick={() => setPhotoIdx(i)} className={`shrink-0 rounded-lg ring-2 ${i === photoIdx ? "ring-emerald-700" : "ring-transparent"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrl(ph)} alt="" className="h-14 w-14 rounded-lg object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <div>
                <div className="text-2xl font-semibold">{money(open.price, cur)}</div>
                <div className={`mt-1 text-sm ${open.in_stock ? "text-emerald-800" : "text-stone-400"}`}>{open.in_stock ? t("c.in_stock") : t("c.out_of_stock")}</div>
              </div>
              {open.description && <p className="whitespace-pre-line text-sm text-stone-600">{open.description}</p>}
              {open.sizes.length > 0 && open.in_stock && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-stone-600">{t("c.choose_size")}</div>
                  <div className="flex flex-wrap gap-2">
                    {open.sizes.map((s) => (
                      <button key={s} type="button" onClick={() => setSize(s)}
                        className={`min-w-11 rounded-lg border px-3 py-1.5 text-sm ${size === s ? "border-emerald-800 bg-emerald-800 text-white" : "border-stone-300"}`}>{s}</button>
                    ))}
                  </div>
                </div>
              )}
              <Button onClick={add} disabled={!open.in_stock || (open.sizes.length > 0 && !size)} className="mt-auto py-3">
                {open.in_stock ? (open.sizes.length && !size ? t("c.choose_size") : t("c.add")) : t("c.out_of_stock")}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title={t("c.cart")}>
        {done && <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{done}</p>}
        {items.length === 0 ? (!done && <p className="py-6 text-center text-stone-400">{t("c.empty")}</p>) : (
          <>
            <ul className="divide-y divide-stone-100">
              {items.map((i) => {
                const p = byId[i.product_id];
                const idx = cart.indexOf(i);
                return (
                  <li key={`${i.product_id}-${i.size}`} className="flex items-center gap-3 py-3">
                    <Photo p={p} className="h-14 w-14 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{p.name}</div>
                      {i.size && <div className="text-xs text-stone-500">{t("c.size")}: {i.size}</div>}
                      <div className="text-sm font-medium">{money(p.price * i.qty, cur)}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className="rounded-md border border-stone-200 p-1" onClick={() => changeQty(idx, -1)} aria-label="-"><Minus className="h-3.5 w-3.5" /></button>
                      <span className="w-6 text-center text-sm">{i.qty}</span>
                      <button type="button" className="rounded-md border border-stone-200 p-1" onClick={() => changeQty(idx, 1)} aria-label="+"><Plus className="h-3.5 w-3.5" /></button>
                      <button type="button" className="ml-1 p-1 text-stone-400 hover:text-red-600" onClick={() => setCart((c) => c.filter((_, j) => j !== idx))} aria-label={t("a.delete")}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex justify-between border-t border-stone-200 pt-3 font-semibold">
              <span>{t("o.total")}</span><span>{money(total, cur)}</span>
            </div>

            <form onSubmit={(e) => submit("form", e)} className="mt-5 space-y-3">
              <h3 className="font-medium">{t("c.checkout")}</h3>
              <Field label={t("c.name")}><Input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label={t("c.phone")}><Input required type="tel" maxLength={30} autoComplete="tel" placeholder="+996" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
              <Field label={t("c.comment")}><Textarea rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
              <ErrorText>{error}</ErrorText>
              <div className="flex flex-col gap-2 pt-1">
                {shop.whatsapp && (
                  <Button disabled={busy} variant="plain" onClick={() => submit("whatsapp")} className="bg-[#1f9d55] py-3 hover:bg-[#188a49]">{t("c.send_whatsapp")}</Button>
                )}
                {shop.telegram && (
                  <Button disabled={busy} variant="plain" onClick={() => submit("telegram")} className="bg-[#2a9fd8] py-3 hover:bg-[#2388ba]">{t("c.send_telegram")}</Button>
                )}
                <Button type="submit" disabled={busy} variant={shop.whatsapp || shop.telegram ? "secondary" : "primary"} className="py-3">
                  {busy ? t("a.loading") : t("c.send_form")}
                </Button>
              </div>
            </form>
          </>
        )}
      </Modal>
    </div>
  );
}
