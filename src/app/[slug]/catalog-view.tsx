"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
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
import { photoUrl, supabase } from "@/lib/supabase";
import { LangSwitch, useT } from "@/lib/i18n";
import { errKey, money } from "@/lib/format";
import type { Catalog, CatalogProduct } from "@/lib/types";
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
    setLoaded(true);
  }, [storeKey]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storeKey, JSON.stringify(cart));
    } catch {}
  }, [cart, storeKey, loaded]);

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
  const sizes = [...new Set(products.flatMap((p) => p.sizes))];
  const list = products
    .filter(
      (p) =>
        (!cat || p.category === cat) &&
        (!stock || available(p)) &&
        (!filter ||
          (available(p) && (p.available_sizes ?? p.sizes).includes(filter))) &&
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
  const total = items.reduce((a, i) => a + i.qty * byId[i.product_id].price, 0);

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

  function orderText(number: number, confirmedTotal: number) {
    const lines = items.map((i) => {
      const p = byId[i.product_id];
      return `• ${p.name}${i.size ? ` (${i.size})` : ""} × ${i.qty} — ${money(p.price * i.qty, cur)}`;
    });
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
    const { data: res, error } = await supabase.rpc("place_order", {
      p_slug: shop.slug,
      p_name: name,
      p_phone: phone,
      p_comment: details,
      p_channel: "form",
      p_items: items.map((i) => ({
        product_id: i.product_id,
        size: i.size,
        qty: i.qty,
      })),
    });
    setBusy(false);
    if (error) {
      setError(t(errKey(error)));
      return;
    }
    const { number, total: confirmedTotal } = res as {
      number: number;
      total: number;
    };
    const text = orderText(number, confirmedTotal ?? total);
    setCart([]);
    setComment("");
    setReceipt(text);
    setDone(t("c.sent", { n: number }));
  }
  return (
    <div className="min-h-screen bg-[#fafaf6] text-[#16352e]">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-[#fafaf6]/95 backdrop-blur">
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
          {hero && (
            <img
              alt=""
              src={photoUrl(hero)}
              className="absolute inset-0 -z-20 size-full object-cover"
            />
          )}
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-black/70 via-black/35 to-black/10" />
          <h1 className="text-4xl font-semibold tracking-tight wrap-anywhere sm:text-6xl">
            {shop.name}
          </h1>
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
            <span className="flex items-center gap-2">
              <MapPin size={16} />
              {brand.address}
            </span>
          )}
          {brand.hours && (
            <span className="flex items-center gap-2">
              <Clock size={16} />
              {brand.hours}
            </span>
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
        <div className="mt-8 mb-4 flex flex-wrap items-center gap-2">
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
            <button
              key={p.id}
              onClick={() => show(p)}
              className="group flex min-w-0 flex-col text-left"
            >
              <div className="relative w-full overflow-hidden rounded-2xl bg-stone-100">
                <Photo
                  p={p}
                  className={`aspect-[4/5] w-full transition-transform duration-500 group-hover:scale-105 ${available(p) ? "" : "opacity-50"}`}
                />
                {(!available(p) || p.featured) && (
                  <span className="absolute top-3 left-3 rounded-full bg-[#dcf8e8] px-3 py-1 text-xs font-medium">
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
              </div>
              <span className="mt-3 line-clamp-2 text-sm">{p.name}</span>
              <strong className="mt-1">{money(p.price, cur)}</strong>
              <span className="mt-1 max-w-full truncate text-xs text-stone-500">
                {(p.available_sizes ?? p.sizes).join(" · ")}
              </span>
            </button>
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
                <div className="text-2xl font-semibold">
                  {money(open.price, cur)}
                </div>
                <div
                  className={`mt-1 text-sm ${available(open) ? "text-emerald-800" : "text-stone-400"}`}
                >
                  {available(open) ? t("c.in_stock") : t("c.out_of_stock")}
                </div>
              </div>
              {open.description && (
                <p className="whitespace-pre-line text-sm text-stone-600">
                  {open.description}
                </p>
              )}
              {open.sizes.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-medium text-stone-600">
                    {t("c.choose_size")}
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
                    ? t("c.choose_size")
                    : t("c.add")
                  : t("c.out_of_stock")}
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
                            {t("c.size")}: {i.size}
                          </div>
                        )}
                        <div className="text-sm font-medium">
                          {money(p.price * i.qty, cur)}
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
    </div>
  );
}
