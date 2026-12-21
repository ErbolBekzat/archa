"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Heart,
  ImageIcon,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { Button, Input, Modal } from "@/components/ui";
import type { Item, Promo, ShopProps, Variant } from "./model";
import { active, applies } from "./pricing";
import { BusinessCard } from "./profile";

const favouritesKey = "archa.phase-one.favourites";
const money = (n: number) => n.toLocaleString("ru-RU") + " сом";

function offer(p: Promo, ky: boolean) {
  switch (p.kind) {
    case "percent":
      return "−" + p.value + "%";
    case "fixed":
      return "−" + money(p.value);
    case "bundle":
      return p.buy + " + " + p.free;
    case "second":
      return (ky ? "Экинчисине −" : "На второй −") + p.value + "%";
    case "gift":
      return ky ? "Белек" : "Подарок";
    case "minimum":
      return (
        "−" +
        p.value +
        "% " +
        (ky ? money(p.minimum) + "дон" : "от " + money(p.minimum))
      );
  }
}

function Photo({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState("");
  if (!src || src === failed)
    return (
      <span
        className={
          "grid place-items-center bg-stone-100 text-stone-400 " + className
        }
      >
        <ImageIcon />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(src)}
      className={"object-cover " + className}
    />
  );
}

function Spotlight({
  promo,
  ky,
  show,
}: {
  promo: Promo;
  ky: boolean;
  show: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const key = "archa.phase-one.spotlight." + promo.id + "." + promo.start;
    const frame = requestAnimationFrame(() => {
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {
        /* Private browsing may disable storage. */
      }
      dialog.showModal();
    });
    return () => {
      cancelAnimationFrame(frame);
      dialog.close();
    };
  }, [promo.id, promo.start]);
  return (
    <dialog
      ref={ref}
      aria-label={promo.name}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-emerald-900 text-white"
    >
      <div className="relative isolate flex min-h-full items-end">
        {promo.image && (
          <Photo
            src={promo.image}
            alt=""
            className="absolute inset-0 -z-20 size-full"
          />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/35 to-transparent" />
        <button
          type="button"
          aria-label={ky ? "Жабуу" : "Закрыть"}
          className="absolute right-5 top-5 rounded-full bg-black/45 p-3"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        <div className="max-w-3xl space-y-5 break-words p-7 pb-16 sm:p-20">
          <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-emerald-900">
            {offer(promo, ky)}
          </span>
          <h2 className="text-4xl font-semibold sm:text-6xl">{promo.name}</h2>
          <p className="text-lg">{promo.description}</p>
          <Button
            variant="secondary"
            onClick={() => {
              ref.current?.close();
              show();
            }}
          >
            {ky ? "Товарларды көрүү" : "Смотреть товары"}{" "}
            <ArrowRight size={18} />
          </Button>
        </div>
      </div>
    </dialog>
  );
}

export default function Storefront({
  data,
  channel,
  cart,
  setCart,
  ky,
  busy,
  now,
}: ShopProps) {
  const online = channel === "online";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [onlySaved, setOnlySaved] = useState(false);
  const [promoId, setPromoId] = useState("");
  const [itemId, setItemId] = useState("");
  const [variantId, setVariantId] = useState("");
  const catalog = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      const ids: unknown = JSON.parse(
        localStorage.getItem(favouritesKey) || "[]",
      );
      if (Array.isArray(ids)) {
        const frame = requestAnimationFrame(() =>
          setSaved(ids.filter((id) => typeof id === "string")),
        );
        return () => cancelAnimationFrame(frame);
      }
    } catch {
      /* Use in-memory favourites when storage is unavailable. */
    }
  }, []);

  function heart(item: Item) {
    const liked = saved.includes(item.id);
    return (
      <button
        type="button"
        aria-pressed={liked}
        aria-label={(ky ? "Тандалгандар · " : "Избранное · ") + item.name}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-white/95 text-emerald-900 shadow-sm hover:bg-white"
        onClick={() => {
          const next = liked
            ? saved.filter((id) => id !== item.id)
            : [...saved, item.id];
          setSaved(next);
          try {
            localStorage.setItem(favouritesKey, JSON.stringify(next));
          } catch {
            /* Keep in memory. */
          }
        }}
      >
        <Heart
          size={19}
          className={liked ? "fill-rose-600 text-rose-600" : ""}
        />
      </button>
    );
  }

  const promos = data.promos.filter((p) => active(p, data, channel, now));
  const spotlight = promos.find((p) => p.fullscreen);
  const selectedPromo = promos.find((p) => p.id === promoId);
  const categories = [
    ...new Set(data.products.map((i) => i.category).filter(Boolean)),
  ];
  const term = query.trim().toLowerCase();
  const items = data.products.filter(
    (i) =>
      (!category || i.category === category) &&
      (!online || !onlySaved || saved.includes(i.id)) &&
      (!online || !selectedPromo || applies(selectedPromo, i, data)) &&
      (!term ||
        [
          i.name,
          i.brand,
          i.category,
          ...Object.values(i.specs),
          ...i.variants.flatMap((v) => [v.color, v.size]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term)),
  );
  const selected = data.products.find((i) => i.id === itemId);
  const variant = selected?.variants.find((v) => v.id === variantId);
  const inCart = (v: Variant) => cart.find((l) => l.variant === v.id)?.qty ?? 0;
  const available = (v: Variant) => v.stock > inCart(v);
  function reset(id = "") {
    setQuery("");
    setCategory("");
    setOnlySaved(false);
    setPromoId(id);
  }
  function showPromo(p: Promo) {
    reset(p.id);
    catalog.current?.scrollIntoView({ block: "start" });
  }
  function open(item: Item) {
    setItemId(item.id);
    setVariantId((item.variants.find(available) ?? item.variants[0])?.id ?? "");
  }
  function add(v: Variant) {
    if (!available(v) || busy) return;
    setCart(
      inCart(v)
        ? cart.map((l) => (l.variant === v.id ? { ...l, qty: l.qty + 1 } : l))
        : [...cart, { variant: v.id, qty: 1 }],
    );
    setItemId("");
  }
  function pricing(item: Item) {
    const cents = Math.round(item.price * 100);
    let discount = 0;
    let deal: Promo | undefined;
    for (const p of promos) {
      if (!applies(p, item, data)) continue;
      const amount = Math.min(
        cents,
        p.kind === "fixed"
          ? Math.round(p.value * 100)
          : p.kind === "percent"
            ? Math.round((cents * p.value) / 100)
            : 0,
      );
      if (amount > discount) {
        discount = amount;
        deal = p;
      } else if (!deal && p.kind !== "percent" && p.kind !== "fixed") {
        deal = p;
      }
    }
    const price = discount ? (
      <>
        <span className="block text-emerald-800">
          {money((cents - discount) / 100)}
        </span>
        <del className="block text-xs font-normal text-stone-500">
          {money(item.price)}
        </del>
      </>
    ) : (
      money(item.price)
    );
    return { deal, price };
  }
  function card(item: Item) {
    const { deal, price } = pricing(item);
    const qty = item.variants.reduce((n, v) => n + inCart(v), 0);
    const stock = item.variants.reduce((n, v) => n + v.stock, 0);
    return (
      <article
        key={item.id}
        className="group relative min-w-0 overflow-hidden rounded-2xl border border-stone-200 bg-white transition-shadow hover:shadow-md"
      >
        <button
          type="button"
          onClick={() => open(item)}
          className="block w-full text-left focus-visible:-outline-offset-4"
        >
          <span className="relative block overflow-hidden">
            <Photo
              src={item.photo}
              alt=""
              className="aspect-square w-full transition-transform duration-500 motion-safe:group-hover:scale-105"
            />
            {deal && (
              <span className="absolute bottom-2 left-2 max-w-[90%] rounded-lg bg-emerald-900 px-2 py-1 text-xs font-semibold text-white">
                {offer(deal, ky)}
              </span>
            )}
          </span>
          <span className="block px-3 pt-3">
            <span className="block truncate text-xs text-stone-500">
              {item.brand || item.category}
            </span>
            <span className="mt-1 line-clamp-2 min-h-10 break-words text-sm font-medium">
              {item.name}
            </span>
          </span>
        </button>
        {online && <div className="absolute right-2 top-2">{heart(item)}</div>}
        <div className="flex items-center justify-between gap-1 p-2 pl-3">
          <div className="text-sm font-semibold tabular-nums sm:text-base">
            {price}
            {(!online || !stock) && (
              <div className="text-xs font-normal text-stone-500">
                {stock
                  ? (ky ? "Калды " : "Остаток ") + stock
                  : ky
                    ? "Түгөндү"
                    : "Нет в наличии"}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label={(ky ? "Кошуу · " : "Добавить · ") + item.name}
            disabled={busy || !item.variants.some(available)}
            onClick={() =>
              item.variants.length === 1 ? add(item.variants[0]) : open(item)
            }
            className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl bg-emerald-50 px-1 text-sm font-medium text-emerald-800 hover:bg-emerald-800 hover:text-white disabled:bg-stone-100 disabled:text-stone-400"
          >
            {qty > 0 ? (
              <>
                <Check size={15} />
                {qty}
              </>
            ) : (
              <Plus size={19} />
            )}
          </button>
        </div>
      </article>
    );
  }

  const showCollections =
    online && !onlySaved && !term && !category && !selectedPromo;
  const noStock = ky ? "Түгөндү" : "Нет в наличии";
  const search = ky
    ? "Товар же бренд боюнча издөө"
    : "Поиск по товару или бренду";
  return (
    <div className="min-w-0 space-y-5">
      {online && <BusinessCard profile={data.profile} ky={ky} />}
      {online && spotlight && (
        <Spotlight
          promo={spotlight}
          ky={ky}
          show={() => showPromo(spotlight)}
        />
      )}
      {online && promos.length > 0 && (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {promos.map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() => showPromo(p)}
              className="relative isolate flex min-h-40 min-w-[84%] flex-1 snap-start flex-col items-start justify-center overflow-hidden rounded-2xl bg-emerald-900 p-5 text-left text-white sm:min-w-[48%] sm:p-7"
            >
              {(p.image ||
                data.products.some((i) => i.photo && applies(p, i, data))) && (
                <Photo
                  src={
                    p.image ||
                    data.products.find((i) => i.photo && applies(p, i, data))
                      ?.photo ||
                    ""
                  }
                  alt=""
                  className="absolute inset-y-0 right-0 -z-20 h-full w-2/3"
                />
              )}
              <span className="absolute inset-0 -z-10 bg-linear-to-r from-emerald-900 via-emerald-900/90 to-transparent" />
              <span className="mb-2 rounded-full bg-lime-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                {offer(p, ky)}
              </span>
              <span className="max-w-4/5 break-words text-xl font-semibold sm:text-2xl">
                {p.name}
              </span>
              <span className="mt-1 max-w-3/4 break-words text-sm">
                {p.description}
              </span>
              <ArrowRight
                className="absolute bottom-5 right-5 rounded-full bg-white p-2 text-emerald-900"
                size={36}
              />
            </button>
          ))}
        </div>
      )}
      <section ref={catalog} className="scroll-mt-24 space-y-4">
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <Search
              size={18}
              className="absolute left-3 top-3.5 text-stone-500"
            />
            <Input
              className="h-11 pl-10"
              type="search"
              placeholder={search}
              aria-label={search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {online && (
            <Button
              variant={onlySaved ? "primary" : "secondary"}
              aria-pressed={onlySaved}
              aria-label={ky ? "Тандалгандар" : "Избранное"}
              onClick={() => setOnlySaved(!onlySaved)}
            >
              <Heart size={18} className={onlySaved ? "fill-current" : ""} />
              <span className="hidden sm:inline">
                {ky ? "Тандалгандар" : "Избранное"}
              </span>
              {data.products.filter((p) => saved.includes(p.id)).length}
            </Button>
          )}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {online && selectedPromo && (
            <Button
              variant="secondary"
              className="shrink-0"
              onClick={() => setPromoId("")}
            >
              {selectedPromo.name}
              <X size={15} />
            </Button>
          )}
          {["", ...categories].map((c) => (
            <Button
              key={c}
              aria-pressed={category === c}
              className="shrink-0"
              variant={category === c ? "primary" : "secondary"}
              onClick={() => setCategory(c)}
            >
              {c || (ky ? "Баары" : "Все")}
            </Button>
          ))}
        </div>
        {showCollections &&
          data.collections.map((collection) => {
            const products = collection.products.flatMap((id) =>
              items.filter((i) => i.id === id),
            );
            if (!products.length) return null;
            return (
              <section key={collection.id}>
                <h2 className="mb-3 text-xl font-semibold">
                  {collection.name}
                </h2>
                <div className="grid auto-cols-[45%] grid-flow-col gap-3 overflow-x-auto pb-3 sm:auto-cols-[30%] lg:auto-cols-[calc(25%-0.5625rem)]">
                  {products.map(card)}
                </div>
              </section>
            );
          })}
        <h2 className="text-xl font-semibold">
          {online && onlySaved
            ? ky
              ? "Тандалгандар"
              : "Избранное"
            : ky
              ? "Товарлар"
              : "Товары"}{" "}
          <span className="ml-1 text-sm font-normal text-stone-500">
            {items.length}
          </span>
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map(card)}
        </div>
        {!items.length && (
          <div className="space-y-3 py-10 text-center text-sm text-stone-500">
            <p>{ky ? "Товар табылган жок" : "Товары не найдены"}</p>
            {data.products.length > 0 && (
              <Button variant="secondary" onClick={() => reset()}>
                {ky ? "Баарын көрсөтүү" : "Показать все товары"}
              </Button>
            )}
          </div>
        )}
      </section>
      <Modal
        wide
        open={!!selected}
        title={selected?.name ?? ""}
        onClose={() => setItemId("")}
      >
        {selected && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="relative">
              <Photo
                src={selected.photo}
                alt={selected.name}
                className="max-h-60 w-full rounded-xl sm:aspect-square sm:max-h-none"
              />
              {online && (
                <div className="absolute right-3 top-3">{heart(selected)}</div>
              )}
            </div>
            <div className="min-w-0 space-y-4 break-words">
              <div>
                <div className="text-sm text-stone-500">
                  {[selected.brand, selected.category]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                <div className="text-2xl font-semibold">
                  {pricing(selected).price}
                </div>
              </div>
              {promos
                .filter((p) => applies(p, selected, data))
                .map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"
                  >
                    <strong>
                      {offer(p, ky)} · {p.name}
                    </strong>
                    <p>{p.description}</p>
                  </div>
                ))}
              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  {ky ? "Вариантты тандаңыз" : "Выберите вариант"}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {selected.variants.map((v) => (
                    <Button
                      key={v.id}
                      variant={
                        variantId === v.id && available(v)
                          ? "primary"
                          : "secondary"
                      }
                      aria-pressed={variantId === v.id}
                      disabled={!available(v)}
                      onClick={() => setVariantId(v.id)}
                    >
                      {[v.color, v.size].filter(Boolean).join(" · ") ||
                        (ky ? "Негизги" : "Основной")}
                      {!available(v)
                        ? v.stock
                          ? ky
                            ? " · Себетте"
                            : " · В корзине"
                          : " · " + noStock
                        : !online
                          ? " · " + v.stock
                          : ""}
                    </Button>
                  ))}
                </div>
              </fieldset>
              <Button
                className="w-full"
                disabled={busy || !variant || !available(variant)}
                onClick={() => variant && add(variant)}
              >
                <ShoppingBag size={17} />
                {variant && available(variant)
                  ? ky
                    ? "Себетке кошуу"
                    : "В корзину"
                  : variant?.stock
                    ? ky
                      ? "Баары себетте"
                      : "Всё в корзине"
                    : noStock}
              </Button>
              <dl className="divide-y divide-stone-100 text-sm">
                {Object.entries(selected.specs).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-4 py-2">
                    <dt className="min-w-0 text-stone-500">{key}</dt>
                    <dd className="min-w-0 text-right">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
