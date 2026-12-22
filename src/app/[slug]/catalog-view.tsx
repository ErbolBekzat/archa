"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Gift,
  Heart,
  X,
  Check,
  MapPin,
  Clock,
  Link2,
  ZoomIn,
  Truck,
  Store,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { photoUrl } from "@/lib/supabase";
import { LangSwitch, useT } from "@/lib/i18n";
import { errKey, money } from "@/lib/format";
import type { Catalog, CatalogProduct, CatalogPromotion } from "@/lib/types";
import { applies, promoBadge, quote, type PricingProduct, type Quote } from "@/lib/pricing";
import { openStatus } from "@/lib/tz";
import {
  Button,
  ErrorText,
  Field,
  Input,
  Modal,
  Textarea,
} from "@/components/ui";

type CartItem = { product_id: string; size: string | null; qty: number };

function available(p: CatalogProduct) {
  return (
    p.in_stock && (!p.sizes.length || !!(p.available_sizes ?? p.sizes).length)
  );
}

/** Variant key → its size part ("Красный · 40" → "40") */
function sizeOf(p: CatalogProduct, key: string) {
  return p.colors?.length && p.size_options?.length ? key.split(" · ")[1] ?? key : key;
}
function colorOf(p: CatalogProduct, key: string) {
  return p.colors?.length ? key.split(" · ")[0] : "";
}

function PriceTag({ price, now, cur }: { price: number; now: number; cur: string }) {
  return now < price ? (
    <span className="flex flex-wrap items-baseline gap-x-1.5">
      <strong className="text-red-700">{money(now, cur)}</strong>
      <s className="text-xs text-stone-400">{money(price, cur)}</s>
    </span>
  ) : (
    <strong>{money(price, cur)}</strong>
  );
}

function Photo({
  p,
  className = "",
}: {
  p: CatalogProduct;
  className?: string;
}) {
  if (!p.photos[0])
    return (
      <div
        className={`flex items-center justify-center bg-stone-100 text-stone-300 ${className}`}
      >
        <ShoppingBag className="h-10 w-10" />
      </div>
    );
  return (
    <img
      src={photoUrl(p.photos[0])}
      alt={p.name}
      loading="lazy"
      className={`object-cover ${className}`}
    />
  );
}

export function CatalogView({ data }: { data: Catalog }) {
  const { t, lang } = useT();
  const tr = (ru: string, ky: string) => (lang === "ky" ? ky : ru);
  const { shop, products } = data;
  const cur = shop.currency;
  const brand = shop.brand ?? {};
  const accent = /^#[a-f0-9]{6}$/i.test(brand.accent)
    ? brand.accent
    : "#124b3d";
  const highlight = {
    backgroundColor: accent,
    color:
      parseInt(accent.slice(1, 3), 16) * 0.299 +
        parseInt(accent.slice(3, 5), 16) * 0.587 +
        parseInt(accent.slice(5), 16) * 0.114 >
      154
        ? "#112a22"
        : "white",
  };
  const [stock, setStock] = useState(false);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("");
  const [zoom, setZoom] = useState(false);
  const [shared, setShared] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [address, setAddress] = useState("");
  const [receipt, setReceipt] = useState("");
  const [loaded, setLoaded] = useState(false);
  const method = delivery
    ? tr("Доставка", "Жеткирүү")
    : tr("Самовывоз", "Өзү алып кетүү");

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
  const details = [method, delivery ? address.trim() : "", comment.trim()]
    .filter(Boolean)
    .join("\n");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const promotions = useMemo(() => data.promotions ?? [], [data.promotions]);
  const collections = useMemo(() => data.collections ?? [], [data.collections]);
  const [promoFilter, setPromoFilter] = useState<CatalogPromotion | null>(null);
  const [spotlight, setSpotlight] = useState<CatalogPromotion | null>(null);
  const [favs, setFavs] = useState<string[]>([]);
  const [favOnly, setFavOnly] = useState(false);
  const [color, setColor] = useState("");
  const [gallery, setGallery] = useState<string | null>(null);
  // Server's price when it differs from the preview (promotion ended, limit reached…)
  const [serverQuote, setServerQuote] = useState<{ total: number; savings: number } | null>(null);
  const favKey = `archa.fav.${shop.slug}`;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? "[]");
      if (Array.isArray(saved))
        setCart(
          saved.filter(
            (i) =>
              i &&
              typeof i.product_id === "string" &&
              Number.isInteger(i.qty) &&
              i.qty > 0 &&
              i.qty <= 20,
          ),
        );
    } catch {}
    try {
      const f = JSON.parse(localStorage.getItem(favKey) ?? "[]");
      if (Array.isArray(f)) setFavs(f.filter((x) => typeof x === "string").slice(0, 200));
    } catch {}
    setLoaded(true);
  }, [storeKey, favKey]);
  // Full-screen promotion: once per visit
  useEffect(() => {
    const full = promotions.find((p) => p.fullscreen);
    if (!full) return;
    try {
      const key = `archa.spot.${shop.slug}.${full.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    setSpotlight(full);
  }, [promotions, shop.slug]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storeKey, JSON.stringify(cart));
      localStorage.setItem(favKey, JSON.stringify(favs));
    } catch {}
  }, [cart, favs, storeKey, favKey, loaded]);
  useEffect(() => setServerQuote(null), [cart]);
  const toggleFav = (id: string) =>
    setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  const byId = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products],
  );
  const categories = useMemo(
    () =>
      [...new Set(products.map((p) => p.category).filter(Boolean))] as string[],
    [products],
  );

  useEffect(() => {
    const sync = () => {
      const id = new URL(location.href).searchParams.get("product");
      setOpen(products.find((p) => p.id === id) ?? null);
      setPhotoIdx(0);
      setSize("");
      setShared(false);
      setZoom(false);
      setCartOpen(false);
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [products]);
  const sizes = [
    ...new Set(
      products.flatMap((p) => (p.colors?.length ? p.size_options ?? [] : p.sizes)),
    ),
  ];
  const pricingCollections = useMemo(
    () => collections.map((c) => ({ id: c.id, products: c.products })),
    [collections],
  );
  const promoApplies = (promo: CatalogPromotion, p: CatalogProduct) =>
    applies(
      promo,
      { id: p.id, name: p.name, category: p.category, price: p.price, cost: 0, stock: new Map() },
      pricingCollections,
    );
  const promosFor = (p: CatalogProduct) => promotions.filter((pr) => promoApplies(pr, p));
  /** Price after the best single-item promotion, for the card */
  const cardPrice = (p: CatalogProduct) => {
    let best = 0;
    for (const pr of promosFor(p)) {
      if (pr.kind === "percent") best = Math.max(best, (p.price * pr.value) / 100);
      if (pr.kind === "fixed") best = Math.max(best, Math.min(p.price, pr.value));
    }
    return Math.round((p.price - best) * 100) / 100;
  };
  const filtersActive = !!(cat || q.trim() || filter || stock || favOnly || promoFilter);
  const [hours, setHours] = useState<ReturnType<typeof openStatus>>(null);
  useEffect(() => {
    const update = () => setHours(openStatus(shop.schedule, shop.timezone || "Asia/Bishkek"));
    update();
    const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, [shop.schedule, shop.timezone]);
  const list = products
    .filter(
      (p) =>
        (!cat || p.category === cat) &&
        (!stock || available(p)) &&
        (!favOnly || favs.includes(p.id)) &&
        (!promoFilter || promoApplies(promoFilter, p)) &&
        (!filter ||
          (available(p) &&
            (p.available_sizes ?? p.sizes).some((k) => sizeOf(p, k) === filter))) &&
        [p.name, p.description, p.category]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "asc"
        ? a.price - b.price
        : sort === "desc"
          ? b.price - a.price
          : Number(!!b.featured) - Number(!!a.featured),
    );
  const hero = brand.cover?.startsWith("https://")
    ? brand.cover
    : (products.find((p) => p.featured && p.photos.length)?.photos[0] ??
      products.find((p) => p.photos.length)?.photos[0]);
  const related = products
    .filter((p) => p.id !== open?.id && available(p))
    .sort(
      (a, b) =>
        Number(b.category === open?.category) -
        Number(a.category === open?.category),
    )
    .slice(0, 3);
  const items = cart.filter((i) => byId[i.product_id]);
  const count = items.reduce((a, i) => a + i.qty, 0);
  const gross = items.reduce((a, i) => a + i.qty * byId[i.product_id].price, 0);
  // Preview with the same engine the server uses; the server has the final word
  const preview = useMemo((): Quote | null => {
    if (!items.length) return null;
    const plenty = 999;
    const pool: PricingProduct[] = products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price: p.price,
      cost: 0,
      stock: new Map(
        p.sizes.length
          ? p.sizes.map((k) => [k, available(p) && (p.available_sizes ?? p.sizes).includes(k) ? plenty : 0] as const)
          : [[null, available(p) ? plenty : 0] as const],
      ),
    }));
    for (const pr of promotions)
      if (pr.kind === "gift" && pr.gift_product_id && !pool.some((x) => x.id === pr.gift_product_id))
        pool.push({
          id: pr.gift_product_id,
          name: pr.gift_name ?? pr.name,
          category: null,
          price: Number(pr.gift_price ?? 0),
          cost: 0,
          stock: new Map([[pr.gift_size ?? null, plenty]]),
        });
    try {
      return quote(pool, pricingCollections, promotions, items, "online");
    } catch {
      return null;
    }
  }, [items, products, promotions, pricingCollections]);
  const total = serverQuote?.total ?? preview?.total ?? gross;
  const savings = serverQuote?.savings ?? preview?.savings ?? 0;
  const rowsFor = (i: CartItem) =>
    preview?.rows.filter((r) => !r.gift && r.product_id === i.product_id && r.size === i.size) ?? [];
  const giftRows = preview?.rows.filter((r) => r.gift) ?? [];

  const valid = (i: CartItem) => {
    const p = byId[i.product_id];
    return (
      available(p) &&
      (p.sizes.length
        ? !!i.size && (p.available_sizes ?? p.sizes).includes(i.size)
        : !i.size)
    );
  };
  const unavailable = items.some((i) => !valid(i));
  function close() {
    const url = new URL(location.href);
    url.searchParams.delete("product");
    history.replaceState(null, "", url);
    setOpen(null);
    setZoom(false);
  }
  function show(p: CatalogProduct) {
    const url = new URL(location.href);
    url.searchParams.set("product", p.id);
    history.pushState(null, "", url);
    setShared(false);
    setZoom(false);
    setOpen(p);
    setPhotoIdx(0);
    setSize("");
    setColor("");
  }

  function add() {
    if (!open) return;
    if (open.sizes.length && !size) return;
    const s = open.sizes.length ? size : null;
    setCart((c) => {
      const i = c.findIndex((x) => x.product_id === open.id && x.size === s);
      if (i >= 0)
        return c.map((x, j) =>
          j === i ? { ...x, qty: Math.min(x.qty + 1, 20) } : x,
        );
      return [...c, { product_id: open.id, size: s, qty: 1 }];
    });
    close();
    setCartOpen(true);
    setDone("");
  }

  function changeQty(idx: number, d: number) {
    setCart((c) =>
      c.map((x, j) =>
        j === idx ? { ...x, qty: Math.min(Math.max(x.qty + d, 1), 20) } : x,
      ),
    );
  }

  function orderText(
    number: number,
    confirmedTotal: number,
    rows: { name: string; qty: number; net: number; gift: boolean; promo_name: string | null }[],
  ) {
    const lines = rows.map(
      (r) =>
        `• ${r.gift ? "🎁 " : ""}${r.name} × ${r.qty} — ${money(r.net, cur)}${r.promo_name ? ` (${r.promo_name})` : ""}`,
    );
    return [
      t("c.msg_hello", { n: number }),
      ...lines,
      `${t("c.msg_total")}: ${money(confirmedTotal, cur)}`,
      "",
      `${name}, ${phone}`,
      details,
    ]
      .filter((x, i, a) => x !== "" || i < a.length - 1)
      .join("\n")
      .trim();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || unavailable || !items.length) return;
    if (
      !name.trim() ||
      phone.replace(/\D/g, "").length < 5 ||
      (delivery && !address.trim())
    ) {
      setError(t("err.name_phone_required"));
      return;
    }
    setBusy(true);
    setError("");
    let res: {
      number?: number;
      total?: number;
      error?: string;
      quote?: {
        total: number;
        savings: number;
        rows: { name: string; qty: number; net: number; gift: boolean; promo_name: string | null }[];
      };
    };
    try {
      const response = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: shop.slug,
          name,
          phone,
          comment: details,
          channel: "form",
          cart: items.map((i) => ({ product_id: i.product_id, size: i.size, qty: i.qty })),
          expected_total: total,
        }),
      });
      res = await response.json();
    } catch {
      res = { error: "network" };
    }
    setBusy(false);
    if (res.error || !res.number) {
      if (res.error === "changed" && res.quote) {
        // Prices moved (a promotion ended or reached its limit): show the new total, let the customer confirm
        setServerQuote({ total: res.quote.total, savings: res.quote.savings });
        setError(
          tr(
            "Цены обновились — проверьте итог и отправьте ещё раз",
            "Баалар жаңырды — жыйынтыкты текшерип, кайра жөнөтүңүз",
          ),
        );
      } else if (res.error === "not_configured" || res.error === "unavailable" || res.error === "network") {
        setError(tr("Заказы временно недоступны. Напишите магазину напрямую.", "Буйрутмалар убактылуу иштебейт. Дүкөнгө түз жазыңыз."));
      } else {
        setError(t(errKey({ message: res.error ?? "" })));
      }
      return;
    }
    const number = res.number;
    const text = orderText(number, res.total ?? total, res.quote?.rows ?? []);
    setCart([]);
    setComment("");
    setReceipt(text);
    setDone(t("c.sent", { n: number }));
  }
  return (
    <div className="min-h-screen bg-[#fbf8ef] text-[#16352e]">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-[#fbf8ef]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          {brand.logo?.startsWith("https://") ? (
            <img
              src={brand.logo}
              alt=""
              className="size-10 rounded-full object-cover"
            />
          ) : (
            <span
              style={highlight}
              className="grid size-10 shrink-0 place-items-center rounded-full font-serif text-2xl"
            >
              {shop.name[0]}
            </span>
          )}
          <strong className="mr-auto truncate text-lg tracking-tight">
            {shop.name}
          </strong>
          <LangSwitch />
          <button
            aria-label={t("c.cart")}
            onClick={() => setCartOpen(true)}
            style={highlight}
            className="flex items-center gap-2 rounded-full px-4 py-2.5 text-sm"
          >
            <ShoppingBag size={18} />
            <span className="hidden sm:inline">{t("c.cart")}</span>
            {count || null}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-5 pb-32">
        <section className="relative isolate flex min-h-60 flex-col justify-end overflow-hidden rounded-3xl bg-[#123e33] p-6 text-white sm:min-h-72 sm:p-10">
          {hero ? (
            <img
              alt=""
              src={photoUrl(hero)}
              className="absolute inset-0 -z-20 size-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 -z-20 bg-[url(/ala-too.webp)] bg-cover bg-center" />
          )}
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#082b25]/90 via-[#082b25]/65 to-[#082b25]/25" />
          <h1 className="font-serif text-5xl tracking-tight italic wrap-anywhere sm:text-7xl">
            {shop.name}
          </h1>
          {shop.verified && (
            <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-emerald-900">
              <BadgeCheck size={14} />
              {tr("Проверенный магазин", "Текшерилген дүкөн")}
            </span>
          )}
          {shop.description && (
            <p className="mt-3 max-w-xl text-sm whitespace-pre-line sm:text-base">
              {shop.description}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-4 text-sm font-medium underline underline-offset-4">
            {brand.instagram && (
              <a
                href={`https://instagram.com/${encodeURIComponent(brand.instagram.replace(/^@/, ""))}`}
              >
                Instagram
              </a>
            )}
            {shop.whatsapp && (
              <a href={`https://wa.me/${shop.whatsapp}`}>WhatsApp</a>
            )}
            {shop.telegram && (
              <a href={`https://t.me/${shop.telegram}`}>Telegram</a>
            )}
          </div>
        </section>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {brand.address && (
            <a
              className="flex items-center gap-2 underline-offset-4 hover:underline"
              href={`https://2gis.kg/search/${encodeURIComponent(brand.address)}`}
              target="_blank"
              rel="noreferrer"
            >
              <MapPin size={16} />
              {brand.address}
            </a>
          )}
          {hours ? (
            <details>
              <summary className="flex cursor-pointer items-center gap-2">
                <Clock size={16} />
                <b className={hours.open ? "text-emerald-700" : "text-stone-500"}>
                  {hours.open ? tr("Открыто", "Ачык") : tr("Закрыто", "Жабык")}
                </b>
                {hours.today && <span>· {tr("сегодня", "бүгүн")} {hours.today.replace("-", "–")}</span>}
              </summary>
              <ul className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                {(shop.schedule ?? []).map((range, i) => (
                  <li key={i} className={`contents ${i === hours.day ? "font-semibold" : ""}`}>
                    <span>{(lang === "ky" ? ["Дш", "Шш", "Шр", "Бш", "Жм", "Иш", "Жк"] : ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"])[i]}</span>
                    <span>{range ? range.replace("-", "–") : tr("Выходной", "Дем алыш")}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            brand.hours && (
              <span className="flex items-center gap-2">
                <Clock size={16} />
                {brand.hours}
              </span>
            )
          )}
          {(brand.delivery || brand.payment) && (
            <details>
              <summary className="cursor-pointer underline underline-offset-4">
                {tr("Доставка и оплата", "Жеткирүү жана төлөм")}
              </summary>
              <p className="mt-2 whitespace-pre-line">
                {[brand.delivery, brand.payment].filter(Boolean).join("\n")}
              </p>
            </details>
          )}
        </div>
        {!!shop.gallery?.length && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {shop.gallery.map((ph) => (
              <button key={ph} className="shrink-0" onClick={() => setGallery(ph)} aria-label={tr("Фото магазина", "Дүкөндүн сүрөтү")}>
                <img src={photoUrl(ph)} alt="" loading="lazy" className="h-24 w-32 rounded-xl object-cover" />
              </button>
            ))}
          </div>
        )}
        {!!promotions.length && (
          <div className="mt-6 flex snap-x gap-3 overflow-x-auto pb-2">
            {promotions.map((pr) => (
              <button
                key={pr.id}
                onClick={() => {
                  setPromoFilter(promoFilter?.id === pr.id ? null : pr);
                  document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
                }}
                style={pr.image ? undefined : highlight}
                className={`relative isolate flex min-h-36 w-[85%] max-w-md shrink-0 snap-start flex-col justify-end overflow-hidden rounded-2xl p-5 text-left sm:w-96 ${pr.image ? "text-white" : ""} ${promoFilter?.id === pr.id ? "ring-4 ring-amber-300" : ""}`}
              >
                {pr.image && (
                  <>
                    <img src={photoUrl(pr.image)} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
                    <span className="absolute inset-0 -z-10 bg-linear-to-t from-black/75 via-black/30 to-transparent" />
                  </>
                )}
                <span className="mb-2 w-fit rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-bold text-stone-900">
                  {promoBadge(pr, lang === "ky", cur)}
                </span>
                <span className="text-lg font-semibold">{pr.name}</span>
                {pr.description && <span className="mt-1 line-clamp-2 text-sm opacity-90">{pr.description}</span>}
                {pr.kind === "gift" && pr.gift_name && (
                  <span className="mt-1 flex items-center gap-1 text-sm"><Gift size={14} />{pr.gift_name}</span>
                )}
                {pr.ends_at && (
                  <span className="mt-2 text-xs opacity-80">
                    {tr("До", "Чейин")} {new Date(pr.ends_at).toLocaleDateString(lang === "ky" ? "ky-KG" : "ru-RU", { day: "numeric", month: "long", timeZone: shop.timezone || "Asia/Bishkek" })}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {!filtersActive &&
          collections
            .map((c) => ({ ...c, items: c.products.map((id) => byId[id]).filter(Boolean) }))
            .filter((c) => c.items.length)
            .map((c) => (
              <section key={c.id} className="mt-8">
                <h2 className="mb-3 text-xl font-semibold tracking-tight">{c.name}</h2>
                <div className="flex snap-x gap-3 overflow-x-auto pb-2">
                  {c.items.map((p) => (
                    <button key={p.id} onClick={() => show(p)} className="w-36 shrink-0 snap-start text-left sm:w-44">
                      <div className="relative overflow-hidden rounded-2xl bg-stone-100">
                        <Photo p={p} className={`aspect-[4/5] w-full ${available(p) ? "" : "opacity-50"}`} />
                        {!!promosFor(p).length && (
                          <span className="absolute top-2 left-2 rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-bold text-stone-900">
                            {promoBadge(promosFor(p)[0], lang === "ky", cur)}
                          </span>
                        )}
                      </div>
                      <span className="mt-2 line-clamp-1 block text-sm">{p.name}</span>
                      <PriceTag price={p.price} now={cardPrice(p)} cur={cur} />
                    </button>
                  ))}
                </div>
              </section>
            ))}
        <div id="catalog" className="mt-8 mb-4 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-2xl font-semibold tracking-tight">
            {tr("Каталог", "Каталог")}{" "}
            <span className="text-base font-normal text-stone-500">
              {list.length}
            </span>
          </h2>
          <label className="flex w-full items-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-2 sm:w-56">
            <Search size={17} />
            <input
              type="search"
              className="min-w-0 flex-1 text-sm"
              placeholder={t("c.search")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          {sizes.length > 0 && (
            <select
              aria-label={t("c.size")}
              className="max-w-36 rounded-full border border-stone-200 bg-white px-3 py-2 text-sm"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">{t("c.size")}</option>
              {sizes.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
          <select
            aria-label={tr("Сортировка", "Иреттөө")}
            className="rounded-full border border-stone-200 bg-white px-3 py-2 text-sm"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="">{tr("Рекомендуем", "Сунуштайбыз")}</option>
            <option value="asc">
              {tr("Сначала дешевле", "Арзаны биринчи")}
            </option>
            <option value="desc">
              {tr("Сначала дороже", "Кымбаты биринчи")}
            </option>
          </select>
        </div>
        <div className="mb-5 flex gap-2 overflow-x-auto pb-1 text-sm">
          {["", ...categories].map((c) => (
            <button
              key={c}
              style={cat === c ? highlight : undefined}
              className="shrink-0 rounded-full bg-stone-100 px-4 py-2"
              onClick={() => setCat(c)}
            >
              {c || t("a.all")}
            </button>
          ))}
          {promoFilter && (
            <button
              className="flex shrink-0 items-center gap-1 rounded-full bg-amber-300 px-4 py-2 font-medium text-stone-900"
              onClick={() => setPromoFilter(null)}
            >
              {promoFilter.name}
              <X size={14} />
            </button>
          )}
          <button
            aria-pressed={favOnly}
            style={favOnly ? highlight : undefined}
            className="flex shrink-0 items-center gap-1 rounded-full bg-stone-100 px-4 py-2"
            onClick={() => setFavOnly(!favOnly)}
          >
            <Heart size={14} className={favOnly ? "fill-current" : ""} />
            {tr("Избранное", "Тандалгандар")} {favs.length ? `· ${favs.filter((id) => byId[id]).length}` : ""}
          </button>
          <label className="ml-auto flex shrink-0 items-center gap-2 px-2">
            <input
              type="checkbox"
              checked={stock}
              onChange={(e) => setStock(e.target.checked)}
            />
            {t("c.in_stock")}
          </label>
        </div>
        {!list.length && (
          <div className="py-14 text-center">
            {!products.length ? (
              t("c.empty_catalog")
            ) : (
              <button
                className="underline"
                onClick={() => {
                  setFilter("");
                  setStock(false);
                  setCat("");
                  setQ("");
                  setFavOnly(false);
                  setPromoFilter(null);
                }}
              >
                {tr(
                  "Ничего не найдено · Сбросить фильтры",
                  "Эч нерсе табылган жок · Чыпкаларды тазалоо",
                )}
              </button>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
          {list.map((p) => (
            <div key={p.id} className="relative min-w-0 rounded-2xl border border-stone-200 bg-white pb-4 shadow-sm transition-shadow hover:shadow-md">
            <button
              aria-label={favs.includes(p.id) ? tr("Убрать из избранного", "Тандалгандардан алып салуу") : tr("В избранное", "Тандалгандарга")}
              aria-pressed={favs.includes(p.id)}
              onClick={() => toggleFav(p.id)}
              className="absolute top-2 right-2 z-10 rounded-full bg-white/90 p-2 shadow-sm"
            >
              <Heart size={16} className={favs.includes(p.id) ? "fill-red-500 text-red-500" : "text-stone-600"} />
            </button>
            <button
              onClick={() => show(p)}
              className="group flex w-full min-w-0 flex-col text-left [&>span]:px-3"
            >
              <div className="relative w-full overflow-hidden rounded-t-2xl bg-stone-100">
                <Photo
                  p={p}
                  className={`aspect-[4/5] w-full transition-transform duration-500 group-hover:scale-105 ${available(p) ? "" : "opacity-50"}`}
                />
                {(!available(p) || p.featured) && (
                  <span className="absolute top-2 left-2 max-w-[calc(100%-3.5rem)] rounded-xl bg-[#dcf8e8] px-2 py-1 text-xs font-medium">
                    {available(p)
                      ? tr("Выбор магазина", "Дүкөндүн тандоосу")
                      : t("c.out_of_stock")}
                  </span>
                )}
                {available(p) && (
                  <span className="absolute right-3 bottom-3 rounded-full bg-white p-2 shadow-sm">
                    <Plus size={17} />
                  </span>
                )}
                {available(p) && !!promosFor(p).length && (
                  <span className="absolute bottom-3 left-3 rounded-full bg-amber-300 px-2.5 py-1 text-xs font-bold text-stone-900">
                    {promoBadge(promosFor(p)[0], lang === "ky", cur)}
                  </span>
                )}
              </div>
              <span className="mt-3 line-clamp-2 text-sm font-semibold wrap-anywhere">{p.name}</span>
              <span className="mt-1">
                <PriceTag price={p.price} now={cardPrice(p)} cur={cur} />
              </span>
              <span className="mt-1 max-w-full truncate text-xs text-stone-500">
                {p.colors?.length
                  ? [...new Set((p.available_sizes ?? p.sizes).map((k) => colorOf(p, k)))].join(" · ")
                  : (p.available_sizes ?? p.sizes).join(" · ")}
              </span>
            </button>
            </div>
          ))}
        </div>
        <p className="mt-16 text-center text-xs text-stone-500">
          <Link href="/">{t("c.powered")}</Link>
        </p>
      </main>
      {count > 0 && (
        <button
          onClick={() => setCartOpen(true)}
          style={highlight}
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[92%] max-w-md -translate-x-1/2 items-center gap-3 rounded-full px-6 py-4 font-medium shadow-xl"
        >
          <ShoppingBag size={19} />
          {t("c.cart")} · {count}
          <span className="ml-auto">{money(total, cur)}</span>
        </button>
      )}
      <Modal
        key={open?.id}
        open={!!open}
        onClose={() => (zoom ? setZoom(false) : close())}
        title={open?.name ?? ""}
        wide
      >
        {open && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              {open.photos.length ? (
                <button
                  className="relative block w-full"
                  onClick={() => setZoom(!zoom)}
                  aria-label={tr("Увеличить", "Чоңойтуу")}
                >
                  <img
                    src={photoUrl(open.photos[photoIdx] ?? open.photos[0])}
                    alt={open.name}
                    className={
                      zoom
                        ? "fixed inset-0 z-50 size-full cursor-zoom-out bg-black/95 object-contain"
                        : "aspect-square w-full rounded-xl object-cover"
                    }
                  />
                  <ZoomIn
                    className="absolute right-3 bottom-3 rounded-full bg-white p-1"
                    size={30}
                  />
                  {zoom && (
                    <span className="fixed top-5 right-5 z-50 rounded-full bg-white px-3 py-2">
                      ✕
                    </span>
                  )}
                </button>
              ) : (
                <Photo p={open} className="aspect-square w-full rounded-xl" />
              )}
              {open.photos.length > 1 && (
                <div className="mt-2 flex gap-2 overflow-x-auto">
                  {open.photos.map((ph, i) => (
                    <button
                      key={ph}
                      aria-label={String(i + 1)}
                      type="button"
                      onClick={() => setPhotoIdx(i)}
                      className={`shrink-0 rounded-lg ring-2 ${i === photoIdx ? "ring-emerald-700" : "ring-transparent"}`}
                    >
                      <img
                        src={photoUrl(ph)}
                        alt=""
                        className="h-14 w-14 rounded-lg object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <div>
                {open.brand && <div className="text-xs uppercase tracking-wide text-stone-500">{open.brand}</div>}
                <div className="text-2xl font-semibold">
                  <PriceTag price={open.price} now={cardPrice(open)} cur={cur} />
                </div>
                <div
                  className={`mt-1 text-sm ${available(open) ? "text-emerald-800" : "text-stone-400"}`}
                >
                  {available(open) ? t("c.in_stock") : t("c.out_of_stock")}
                </div>
              </div>
              {promosFor(open).map((pr) => (
                <p key={pr.id} className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                  <b className="shrink-0 rounded-full bg-amber-300 px-2 text-xs leading-5">{promoBadge(pr, lang === "ky", cur)}</b>
                  <span>
                    {pr.name}
                    {pr.kind === "gift" && pr.gift_name && !pr.name.toLowerCase().includes(pr.gift_name.toLowerCase())
                      ? ` · ${tr("подарок", "белек")}: ${pr.gift_name}`
                      : ""}
                    {pr.kind === "minimum" ? ` · ${tr("от", "дан")} ${money(pr.minimum, cur)}` : ""}
                  </span>
                </p>
              ))}
              {open.description && (
                <p className="whitespace-pre-line text-sm text-stone-600">
                  {open.description}
                </p>
              )}
              {!!Object.keys(open.specs ?? {}).length && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  {Object.entries(open.specs ?? {}).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-stone-500">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {!!open.colors?.length && !!open.size_options?.length && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-stone-600">
                    {tr("Цвет", "Түс")}{color ? `: ${color}` : ""}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {open.colors.map((c) => {
                      const any = (open.available_sizes ?? []).some((k) => colorOf(open, k) === c);
                      return (
                        <button
                          key={c}
                          type="button"
                          disabled={!available(open) || !any}
                          onClick={() => {
                            setColor(c);
                            setSize("");
                          }}
                          className={`disabled:line-through disabled:opacity-35 rounded-lg border px-3 py-1.5 text-sm ${color === c ? "border-emerald-800 bg-emerald-800 text-white" : "border-stone-300"}`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {!!open.colors?.length && !!open.size_options?.length ? (
                color && (
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-stone-600">{t("c.choose_size")}</div>
                    <div className="flex flex-wrap gap-2">
                      {open.size_options.map((sz) => {
                        const key = `${color} · ${sz}`;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={!(open.available_sizes ?? []).includes(key)}
                            onClick={() => setSize(key)}
                            className={`disabled:line-through disabled:opacity-35 min-w-11 rounded-lg border px-3 py-1.5 text-sm ${size === key ? "border-emerald-800 bg-emerald-800 text-white" : "border-stone-300"}`}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : open.sizes.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-stone-600">
                    {open.colors?.length ? tr("Выберите цвет", "Түс тандаңыз") : t("c.choose_size")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {open.sizes.map((s) => (
                      <button
                        key={s}
                        disabled={
                          !available(open) ||
                          !(open.available_sizes ?? open.sizes).includes(s)
                        }
                        type="button"
                        onClick={() => setSize(s)}
                        className={`disabled:line-through disabled:opacity-35 min-w-11 rounded-lg border px-3 py-1.5 text-sm ${size === s ? "border-emerald-800 bg-emerald-800 text-white" : "border-stone-300"}`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Button
                style={highlight}
                variant="plain"
                onClick={add}
                disabled={!available(open) || (open.sizes.length > 0 && !size)}
                className="mt-auto py-3"
              >
                {available(open)
                  ? open.sizes.length && !size
                    ? open.colors?.length && !color
                      ? tr("Выберите цвет", "Түс тандаңыз")
                      : t("c.choose_size")
                    : t("c.add")
                  : t("c.out_of_stock")}
              </Button>
              <Button variant="secondary" aria-pressed={favs.includes(open.id)} onClick={() => toggleFav(open.id)}>
                <Heart size={16} className={favs.includes(open.id) ? "fill-red-500 text-red-500" : ""} />
                {favs.includes(open.id) ? tr("В избранном", "Тандалгандарда") : tr("В избранное", "Тандалгандарга")}
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    setShared(true);
                  } catch {
                    window.prompt(tr("Ссылка", "Шилтеме"), location.href);
                  }
                }}
              >
                <Link2 size={16} />
                {shared
                  ? tr("Ссылка скопирована", "Шилтеме көчүрүлдү")
                  : tr("Поделиться", "Бөлүшүү")}
              </Button>
            </div>
            {!!related.length && (
              <section className="sm:col-span-2">
                <h3 className="mb-3 font-semibold">
                  {tr("Смотрите также", "Дагы караңыз")}
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  {related.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => show(p)}
                      className="min-w-0 text-left text-xs"
                    >
                      <Photo
                        p={p}
                        className="mb-2 aspect-square w-full rounded-xl"
                      />
                      <span className="block truncate">{p.name}</span>
                      {money(p.price, cur)}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={cartOpen}
        onClose={() => !busy && setCartOpen(false)}
        title={t("c.cart")}
      >
        {done && (
          <div className="space-y-4">
            <p
              role="status"
              className="rounded-xl bg-emerald-50 p-4 font-medium text-emerald-900"
            >
              <Check />
              {done}
            </p>
            <p className="text-sm whitespace-pre-line">{receipt}</p>
            {(shop.whatsapp || shop.telegram) && (
              <p className="text-sm">
                {tr(
                  "Обсудить заказ с магазином",
                  "Буйрутманы дүкөн менен талкуулоо",
                )}
              </p>
            )}
            <div className="flex gap-4 font-medium underline">
              {shop.whatsapp && (
                <a
                  href={`https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(receipt)}`}
                >
                  WhatsApp
                </a>
              )}
              {shop.telegram && (
                <a
                  href={`https://t.me/${shop.telegram}?text=${encodeURIComponent(receipt)}`}
                >
                  Telegram
                </a>
              )}
            </div>
            <Button variant="secondary" onClick={() => setCartOpen(false)}>
              {tr("Вернуться в каталог", "Каталогго кайтуу")}
            </Button>
          </div>
        )}
        {items.length === 0 ? (
          !done && (
            <p className="py-6 text-center text-stone-400">{t("c.empty")}</p>
          )
        ) : (
          <>
            <fieldset disabled={busy}>
              <ul className="divide-y divide-stone-100">
                {items.map((i) => {
                  const p = byId[i.product_id];
                  const idx = cart.indexOf(i);
                  return (
                    <li
                      key={`${i.product_id}-${i.size}`}
                      className="flex items-center gap-3 py-3"
                    >
                      <Photo p={p} className="h-14 w-14 shrink-0 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">{p.name}</div>
                        {!valid(i) && (
                          <p className="text-xs text-red-700">
                            {t("c.out_of_stock")}
                          </p>
                        )}
                        {i.size && (
                          <div className="text-xs text-stone-500">
                            {p.colors?.length ? tr("Вариант", "Вариант") : t("c.size")}: {i.size}
                          </div>
                        )}
                        {[...new Set(rowsFor(i).filter((r) => r.promo_name && r.discount > 0).map((r) => r.promo_name))].map((n) => (
                          <div key={n} className="text-xs font-medium text-emerald-800">{n}</div>
                        ))}
                        <div className="text-sm font-medium">
                          {rowsFor(i).length && rowsFor(i).some((r) => r.discount > 0) ? (
                            <PriceTag
                              price={p.price * i.qty}
                              now={rowsFor(i).reduce((a, r) => a + r.net, 0)}
                              cur={cur}
                            />
                          ) : (
                            money(p.price * i.qty, cur)
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="rounded-md border border-stone-200 p-1"
                          onClick={() => changeQty(idx, -1)}
                          aria-label="-"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm">{i.qty}</span>
                        <button
                          type="button"
                          className="rounded-md border border-stone-200 p-1"
                          onClick={() => changeQty(idx, 1)}
                          aria-label="+"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="ml-1 p-1 text-stone-400 hover:text-red-600"
                          onClick={() =>
                            setCart((c) => c.filter((_, j) => j !== idx))
                          }
                          aria-label={t("a.delete")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {giftRows.map((g) => (
                <div key={g.product_id + "/" + g.size} className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3 text-sm">
                  <Gift size={18} className="shrink-0 text-emerald-800" />
                  <span className="min-w-0 flex-1">
                    {g.name} × {g.qty}
                    <span className="block text-xs text-emerald-800">{g.promo_name}</span>
                  </span>
                  <b>{tr("Бесплатно", "Акысыз")}</b>
                </div>
              ))}
              {savings > 0 && (
                <div className="mt-2 flex justify-between text-sm text-emerald-800">
                  <span>{tr("Скидка по акциям", "Акциялар боюнча арзандатуу")}</span>
                  <span>−{money(savings, cur)}</span>
                </div>
              )}
              <div className="mt-2 flex justify-between border-t border-stone-200 pt-3 font-semibold">
                <span>{t("o.total")}</span>
                <span>{money(total, cur)}</span>
              </div>

              <form onSubmit={submit} className="mt-5 space-y-3">
                <h3 className="font-medium">{t("c.checkout")}</h3>
                <Field label={t("c.name")}>
                  <Input
                    required
                    maxLength={80}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field label={t("c.phone")}>
                  <Input
                    required
                    type="tel"
                    maxLength={30}
                    autoComplete="tel"
                    placeholder="+996"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="secondary"
                    aria-pressed={!delivery}
                    style={!delivery ? highlight : undefined}
                    onClick={() => setDelivery(false)}
                  >
                    <Store size={16} />
                    {tr("Самовывоз", "Өзү алып кетүү")}
                  </Button>
                  <Button
                    variant="secondary"
                    aria-pressed={delivery}
                    style={delivery ? highlight : undefined}
                    onClick={() => setDelivery(true)}
                  >
                    <Truck size={16} />
                    {tr("Доставка", "Жеткирүү")}
                  </Button>
                </div>
                <p className="text-sm whitespace-pre-line text-stone-600">
                  {[delivery ? brand.delivery : brand.address, brand.payment]
                    .filter(Boolean)
                    .join("\n")}
                </p>
                {delivery && (
                  <Field label={tr("Адрес доставки", "Жеткирүү дареги")}>
                    <Input
                      required
                      pattern=".*\S.*"
                      autoComplete="street-address"
                      value={address}
                      maxLength={150}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </Field>
                )}
                <Field label={t("c.comment")}>
                  <Textarea
                    rows={2}
                    maxLength={330}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </Field>
                <ErrorText>{error}</ErrorText>
                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    type="submit"
                    disabled={busy || unavailable}
                    variant="plain"
                    style={highlight}
                    className="py-3"
                  >
                    {busy ? t("a.loading") : t("c.send_form")}
                  </Button>
                </div>
              </form>
            </fieldset>
          </>
        )}
      </Modal>
      <Modal open={!!spotlight} onClose={() => setSpotlight(null)} title={spotlight?.name ?? ""}>
        {spotlight && (
          <div className="space-y-4">
            {spotlight.image && (
              <img src={photoUrl(spotlight.image)} alt="" className="max-h-[50vh] w-full rounded-2xl object-cover" />
            )}
            <span className="inline-block rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-stone-900">
              {promoBadge(spotlight, lang === "ky", cur)}
            </span>
            {spotlight.description && <p className="whitespace-pre-line">{spotlight.description}</p>}
            <Button
              variant="plain"
              style={highlight}
              className="w-full py-3"
              onClick={() => {
                setPromoFilter(spotlight);
                setSpotlight(null);
                setTimeout(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }), 50);
              }}
            >
              {tr("Смотреть товары", "Товарларды көрүү")}
            </Button>
          </div>
        )}
      </Modal>
      {gallery && (
        <button
          className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4"
          onClick={() => setGallery(null)}
          aria-label={t("a.close")}
        >
          <img src={photoUrl(gallery)} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
        </button>
      )}
    </div>
  );
}
