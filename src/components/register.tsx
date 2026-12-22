"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Minus,
  Package,
  Plus,
  ScanBarcode,
  Search,
  Share2,
  ShoppingBasket,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { photoUrl, supabase } from "@/lib/supabase";
import { errKey, fmtDate, money, today } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Product, Sale } from "@/lib/types";
import { PricingError, quote, type Quote } from "@/lib/pricing";
import { collectionsFrom, livePromos, pricingProduct, type PromotionRow } from "@/lib/shop-pricing";
import { useShop } from "./shop-context";
import { Button, ErrorText, Field, Input } from "./ui";

type Line = {
  product: Product;
  size: string | null;
  qty: number;
  fixed: boolean;
  discount: string;
};
const methods = ["cash", "card", "qr", "transfer"];
export function paymentLabel(method: string, lang: string) {
  return (
    (
      {
        cash: lang === "ky" ? "Накталай" : "Наличные",
        card: "Карта",
        transfer: lang === "ky" ? "Которуу" : "Перевод",
        qr: "QR",
      } as Record<string, string>
    )[method] ?? method
  );
}

function Scanner({ result }: { result: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const { lang } = useT();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stream: MediaStream | undefined,
      stopped = false;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    async function start() {
      try {
        const Detector = (
          window as Window & {
            BarcodeDetector?: new () => {
              detect(el: HTMLVideoElement): Promise<{ rawValue: string }[]>;
            };
          }
        ).BarcodeDetector;
        if (!Detector) throw Error();
        const detector = new Detector();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        const el = video.current;
        if (stopped || !el) return stop();
        el.srcObject = stream;
        await el.play();
        while (!stopped) {
          const [code] = await detector.detect(el);
          if (!stopped && code?.rawValue) return result(code.rawValue);
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      } catch {
        stop();
        if (!stopped) setFailed(true);
      }
    }
    start();
    return () => {
      stopped = true;
      stop();
    };
  }, [result]);
  return failed ? (
    <p className="p-3 text-sm">
      {lang === "ky"
        ? "Сканер жеткиликсиз. Кодду кол менен киргизиңиз."
        : "Сканер недоступен. Введите код вручную."}
    </p>
  ) : (
    <video muted playsInline ref={video} className="mx-auto h-40 rounded-xl" />
  );
}

type Props = {
  initialId: string | null;
  kind: "sales" | "purchases";
  close: () => void;
  changed: (date: string) => void;
};

export function Register({ initialId, kind, close, changed }: Props) {
  const { t, lang } = useT();
  const ky = lang === "ky";
  const { products, stock, shop, isOwner } = useShop();
  const sale = kind === "sales";
  const cur = shop.currency;
  const dialog = useRef<HTMLDialogElement>(null);
  const initial = products.find((p) => p.id === initialId && !p.is_archived);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [sizing, setSizing] = useState<Product | null>(
    initial?.sizes.length ? initial : null,
  );
  const [history, setHistory] = useState<string[]>([]);
  const [cart, setCart] = useState<Line[]>(
    initial && !initial.sizes.length
      ? [{ product: initial, size: null, qty: 1, fixed: false, discount: "" }]
      : [],
  );
  const [review, setReview] = useState(false);
  const [date, setDate] = useState(today);
  const [payment, setPayment] = useState("cash");
  const [saved, setSaved] = useState<Sale[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const totalLabel = ky ? "Жалпы" : "Итого";
  const cartLabel = ky ? "Себет" : "Корзина";
  const scan = ky ? "Штрихкодду окуу" : "Сканировать штрихкод";

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  // Live till promotions (sales only)
  const [promoData, setPromoData] = useState<{
    rows: PromotionRow[];
    usage: { promo_id: string; uses: number }[];
    items: { collection_id: string; product_id: string }[];
  } | null>(null);
  useEffect(() => {
    if (!sale) return;
    Promise.all([
      supabase.from("promotions").select("*").eq("shop_id", shop.id).eq("enabled", true),
      supabase.from("promotion_usage").select("promo_id, uses"),
      supabase.from("collection_items").select("collection_id, product_id").eq("shop_id", shop.id),
    ]).then(([p, u, i]) =>
      setPromoData({
        rows: (p.data ?? []) as PromotionRow[],
        usage: (u.data ?? []) as { promo_id: string; uses: number }[],
        items: (i.data ?? []) as { collection_id: string; product_id: string }[],
      }),
    );
  }, [sale, shop.id]);

  useEffect(() => {
    supabase
      .from(kind)
      .select("product_id")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data }) =>
        setHistory((data ?? []).map((row) => row.product_id)),
      );
  }, [kind, shop.id]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const active = products.filter((p) => !p.is_archived);
    if (query)
      return active.filter((p) =>
        [p.name, p.category, p.barcode].some((v) =>
          v?.toLowerCase().includes(query),
        ),
      );
    if (!tab) return active;
    const counts = new Map<string, number>();
    for (const id of history) counts.set(id, (counts.get(id) ?? 0) + 1);
    const ids = [...counts.keys()];
    if (tab === 1) ids.sort((a, b) => counts.get(b)! - counts.get(a)!);
    const index = new Map(active.map((p) => [p.id, p]));
    return ids.flatMap((id) => index.get(id) ?? []).slice(0, 24);
  }, [history, products, search, tab]);

  const price = (p: Product) => Number(sale ? p.price : p.unit_cost);
  const left = (p: Product, size: string | null) =>
    size
      ? (stock[p.id]?.variants?.[size] ?? 0)
      : (stock[p.id]?.available ?? stock[p.id]?.stock ?? 0);
  const lines = cart.map((line) => {
    const gross = price(line.product) * line.qty;
    const discount = Number(
      (Number(line.discount) / (line.fixed ? gross || 1 : 100)).toFixed(4),
    );
    return {
      ...line,
      gross,
      discount,
      net:
        Math.round(
          (Math.round(gross * 100) * (10000 - Math.round(discount * 10000))) /
            10000,
        ) / 100,
    };
  });
  // Promotion pricing: the engine picks the best combination; manual discounts replace promotions on their line
  const priced = useMemo((): { quote: Quote | null; problem: string } => {
    if (!sale || !promoData || !cart.length) return { quote: null, problem: "" };
    const promos = livePromos(promoData.rows, promoData.usage, "pos");
    const ids = new Set([
      ...cart.map((l) => l.product.id),
      ...promos.flatMap((p) => (p.gift_product_id ? [p.gift_product_id] : [])),
    ]);
    const pool = products.filter((p) => ids.has(p.id)).map((p) => pricingProduct(p, stock[p.id]));
    try {
      return {
        quote: quote(
          pool,
          collectionsFrom(promoData.items),
          promos,
          lines.map((l) => ({
            product_id: l.product.id,
            size: l.size,
            qty: l.qty,
            manual: l.discount * 100 || undefined,
          })),
          "pos",
        ),
        problem: "",
      };
    } catch (e) {
      return { quote: null, problem: e instanceof PricingError ? e.message : "invalid" };
    }
  }, [sale, promoData, cart, lines, products, stock]);
  const rowsFor = (id: string, size: string | null) =>
    priced.quote?.rows.filter((r) => !r.gift && r.product_id === id && r.size === size) ?? [];
  const gifts = priced.quote?.rows.filter((r) => r.gift) ?? [];
  const total = priced.quote ? priced.quote.total : lines.reduce((sum, item) => sum + item.net, 0);
  const count = cart.reduce((sum, item) => sum + item.qty, 0);

  function add(product: Product, size: string | null = null) {
    if (product.sizes.length && !size) {
      setSizing(product);
      return;
    }
    setSizing(null);
    setCart((prev) => {
      const item = prev.find(
        (l) => l.product.id === product.id && l.size === size,
      );
      return item
        ? prev.map((l) => (l === item ? { ...l, qty: l.qty + 1 } : l))
        : [...prev, { product, size, qty: 1, fixed: false, discount: "" }];
    });
  }
  function patch(i: number, change: Partial<Line>) {
    setCart((prev) => prev.map((l, j) => (i === j ? { ...l, ...change } : l)));
  }
  function dismiss() {
    if (busy) return;
    if (sizing) return setSizing(null);
    if (scanning) return setScanning(false);
    if (review && !saved.length) return setReview(false);
    if (
      !cart.length ||
      saved.length ||
      confirm(ky ? "Себетти тазалайсызбы?" : "Очистить корзину?")
    )
      close();
  }

  async function save() {
    if (!lines.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const ticket = sale ? crypto.randomUUID() : undefined;
      if (sale && priced.problem) throw new Error(priced.problem);
      const payload =
        sale && priced.quote
          ? priced.quote.rows.map((r) => ({
              product_id: r.product_id,
              shop_id: shop.id,
              size: r.size,
              qty: r.qty,
              date,
              ticket,
              payment,
              discount: r.discount,
              promo_id: r.promo_id,
            }))
          : lines.map(({ product, size, qty, discount }) => ({
              product_id: product.id,
              shop_id: shop.id,
              size,
              qty,
              date,
              ...(sale ? { ticket, payment, discount } : {}),
            }));
      const { error, data } = await supabase
        .from(kind)
        .insert(payload)
        .select();
      if (error) throw error;
      setSaved(data as Sale[]);
      changed(date);
    } catch (e) {
      setError(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!isOwner || busy || !confirm(t("a.confirm_delete"))) return;
    setBusy(true);
    const { error } = await supabase
      .from(kind)
      .delete()
      .eq("shop_id", shop.id)
      .in(
        "id",
        saved.map((r) => r.id),
      );
    setBusy(false);
    if (error) return setError(t(errKey(error)));
    changed(date);
    close();
  }
  const receipt = [
    shop.name,
    fmtDate(date),
    ...(sale ? [paymentLabel(payment, lang)] : []),
    ...saved.map((r) =>
      [
        products.find((p) => p.id === r.product_id)?.name,
        r.size,
        "×",
        r.qty,
        "—",
        money(sale ? r.revenue : r.qty * r.unit_cost, cur),
      ]
        .filter(Boolean)
        .join(" "),
    ),
    totalLabel +
      " " +
      money(
        saved.reduce(
          (sum, r) => sum + Number(sale ? r.revenue : r.qty * r.unit_cost),
          0,
        ),
        cur,
      ),
  ].join("\n");
  async function share() {
    try {
      if (navigator.share) return await navigator.share({ text: receipt });
      await navigator.clipboard.writeText(receipt);
      setCopied(true);
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError"))
        setError(ky ? "Текстти көчүрүңүз" : "Скопируйте текст чека вручную");
    }
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      className="m-auto h-dvh max-h-dvh w-full max-w-6xl bg-stone-50 text-[#123D32] backdrop:bg-black/40 sm:h-[90dvh] sm:rounded-3xl"
    >
      <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
        <header className="flex items-center justify-between border-b border-black/5 bg-emerald-900 px-4 py-3 text-white">
          <h2 className="font-semibold">
            {t(sale ? "m.add_sale" : "m.add_purchase")}
          </h2>
          <button
            aria-label={t("a.cancel")}
            className="rounded-full bg-white/15 p-2"
            onClick={dismiss}
          >
            <X size={19} />
          </button>
        </header>
        {saved.length ? (
          <div className="mx-auto w-full max-w-md space-y-4 overflow-auto p-6 text-center">
            <Check
              className="mx-auto rounded-full bg-emerald-100 p-3"
              size={56}
            />
            <h3 className="text-xl font-bold">
              {ky ? "Сакталды" : "Сохранено"}
            </h3>
            <div className="select-text rounded-xl bg-white p-5 text-left whitespace-pre-wrap">
              {receipt}
            </div>
            <ErrorText>{error}</ErrorText>
            <Button onClick={share}>
              <Share2 size={16} />
              {copied
                ? ky
                  ? "Көчүрүлдү"
                  : "Скопировано"
                : ky
                  ? "Чекти бөлүшүү"
                  : "Поделиться чеком"}
            </Button>
            <div className="flex flex-wrap justify-center gap-2">
              {isOwner && (
                <Button variant="danger" disabled={busy} onClick={undo}>
                  <Undo2 size={16} />
                  {ky ? "Жокко чыгаруу" : "Отменить операцию"}
                </Button>
              )}
              <Button variant="secondary" disabled={busy} onClick={close}>
                {ky ? "Даяр" : "Готово"}
              </Button>
            </div>
          </div>
        ) : (
          <div inert={busy || !!sizing} className="flex min-h-0 flex-1">
            <section
              className={`min-w-0 flex-1 flex-col ${review ? "hidden" : "flex"} md:flex`}
            >
              <div className="space-y-3 px-4 py-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search
                      size={18}
                      className="absolute top-3 left-3 text-stone-400"
                    />
                    <Input
                      type="search"
                      className="h-11 pl-10!"
                      placeholder={
                        ky ? "Аталышы же штрихкод" : "Название или штрихкод"
                      }
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        const p =
                          visible.find(
                            (p) => p.barcode && p.barcode === search.trim(),
                          ) ?? (visible.length === 1 ? visible[0] : null);
                        if (p) {
                          add(p);
                          setSearch("");
                        }
                      }}
                    />
                  </div>
                  <button
                    title={scan}
                    aria-label={scan}
                    onClick={() => setScanning(!scanning)}
                    className="rounded-xl bg-[#123D32] px-3 text-white"
                  >
                    {scanning ? <X /> : <ScanBarcode />}
                  </button>
                </div>
                {scanning && (
                  <Scanner
                    result={(code) => {
                      setSearch(code);
                      setScanning(false);
                    }}
                  />
                )}
                <div className="flex gap-2 overflow-x-auto">
                  {[
                    t("a.all"),
                    ky ? "Көп алынган" : "Частые",
                    ky ? "Акыркы" : "Недавние",
                  ].map((label, i) => (
                    <button
                      key={i}
                      aria-pressed={tab === i && !search}
                      onClick={() => {
                        setTab(i);
                        setSearch("");
                      }}
                      className="rounded-full bg-white px-4 py-2 text-sm font-medium whitespace-nowrap aria-pressed:bg-[#123D32] aria-pressed:text-white"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-auto p-4 pt-1 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-4">
                {!visible.length && (
                  <p className="col-span-full py-10 text-center text-stone-500">
                    {ky ? "Товар табылган жок" : "Товары не найдены"}
                  </p>
                )}
                {visible.map((p) => {
                  const n = cart.reduce(
                    (s, l) => s + (l.product.id === p.id ? l.qty : 0),
                    0,
                  );
                  return (
                    <button
                      key={p.id}
                      onClick={() => add(p)}
                      className="relative flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white text-left shadow-sm transition hover:border-emerald-600 hover:shadow-md"
                    >
                      {p.photos[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoUrl(p.photos[0])}
                          alt=""
                          loading="lazy"
                          className="aspect-[4/3] w-full object-cover"
                        />
                      ) : (
                        <span className="grid aspect-[4/3] w-full place-items-center bg-[#e5eee9]">
                          <Package className="opacity-30" size={36} />
                        </span>
                      )}
                      <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-[#123D32] text-sm font-semibold text-white">
                        {n || <Plus size={18} />}
                      </span>
                      <span className="line-clamp-2 px-3 pt-2 text-sm font-medium wrap-anywhere">
                        {p.name}
                      </span>
                      <span className="mt-auto px-3 pt-1 font-semibold">
                        {money(price(p), cur)}
                      </span>
                      <span className="px-3 pb-3 text-xs text-stone-500">
                        {t("p.stock")} · {left(p, null)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                disabled={!cart.length}
                onClick={() => setReview(true)}
                className="flex justify-between bg-[#123D32] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] font-semibold text-white md:hidden"
              >
                <span className="flex gap-2">
                  <ShoppingBasket size={20} />
                  {cartLabel} · {count}
                </span>
                {money(total, cur)}
              </button>
            </section>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
              className={`w-full flex-col border-l border-black/5 bg-white md:flex md:w-[350px] ${review ? "flex" : "hidden"}`}
            >
              <div className="flex items-center gap-2 p-4 font-semibold">
                <button
                  type="button"
                  className="md:hidden"
                  aria-label={t("a.cancel")}
                  onClick={() => setReview(false)}
                >
                  <ArrowLeft />
                </button>
                {cartLabel} · {count}
              </div>
              <div className="flex-1 space-y-4 overflow-auto px-4 pb-3">
                {!cart.length && (
                  <p className="rounded-xl bg-emerald-50 p-4 text-sm">
                    {t("m.choose_product")}
                  </p>
                )}
                {cart.map(({ product: p, size, qty, discount, fixed }, i) => {
                  const available = left(p, size);
                  return (
                    <div
                      key={p.id + "/" + size}
                      className="space-y-2 border-b border-black/5 pb-3"
                    >
                      <div className="flex justify-between gap-2 text-sm font-semibold">
                        <span className="wrap-anywhere">
                          {p.name} {size}
                        </span>
                        <span className="shrink-0 text-right">
                          {priced.quote ? (
                            <>
                              {rowsFor(p.id, size).some((r) => r.discount > 0) && (
                                <s className="mr-1 text-xs font-normal text-stone-400">
                                  {money(lines[i].gross, cur)}
                                </s>
                              )}
                              {money(rowsFor(p.id, size).reduce((a, r) => a + r.net, 0), cur)}
                            </>
                          ) : (
                            money(lines[i].net, cur)
                          )}
                        </span>
                      </div>
                      {[...new Set(rowsFor(p.id, size).filter((r) => r.promo_name).map((r) => r.promo_name))].map((name) => (
                        <p key={name} className="text-xs font-medium text-emerald-800">
                          {(ky ? "Акция" : "Акция") + " · " + name}
                        </p>
                      ))}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center rounded-xl bg-[#edf5ef]">
                          <button
                            type="button"
                            aria-label="−"
                            className="p-3"
                            disabled={qty <= 1}
                            onClick={() => patch(i, { qty: qty - 1 })}
                          >
                            <Minus size={15} />
                          </button>
                          <input
                            aria-label={t("m.qty")}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            required
                            value={qty || ""}
                            className="w-12 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                            onChange={(e) =>
                              patch(i, { qty: Number(e.target.value) })
                            }
                          />
                          <button
                            type="button"
                            aria-label="+"
                            className="p-3"
                            onClick={() => patch(i, { qty: qty + 1 })}
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                        <button
                          type="button"
                          aria-label={t("a.delete")}
                          className="p-2 text-stone-500"
                          onClick={() =>
                            setCart(cart.filter((_, j) => j !== i))
                          }
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                      {sale && (
                        <div className="flex items-center gap-2 text-sm">
                          <label className="flex min-w-0 flex-1 items-center gap-2">
                            {t("m.discount")}
                            <Input
                              type="number"
                              min={0}
                              max={fixed ? lines[i].gross : 100}
                              step="0.01"
                              inputMode="decimal"
                              placeholder="0"
                              value={discount}
                              onChange={(e) =>
                                patch(i, { discount: e.target.value })
                              }
                            />
                          </label>
                          <select
                            aria-label={t("m.discount")}
                            className="rounded-lg bg-stone-100 p-2"
                            value={fixed ? "fixed" : "percent"}
                            onChange={(e) =>
                              patch(i, {
                                fixed: e.target.value === "fixed",
                                discount: "",
                              })
                            }
                          >
                            <option value="percent">%</option>
                            <option value="fixed">{cur}</option>
                          </select>
                        </div>
                      )}
                      {sale && qty > available && (
                        <p className="text-xs text-amber-700">
                          {t("m.over_stock", { n: available })}
                        </p>
                      )}
                    </div>
                  );
                })}
                {gifts.map((g) => (
                  <div key={g.product_id + "/" + g.size} className="flex justify-between rounded-xl bg-emerald-50 p-3 text-sm">
                    <span className="wrap-anywhere">
                      🎁 {g.name} × {g.qty}
                      <span className="block text-xs text-emerald-800">{g.promo_name}</span>
                    </span>
                    <span className="shrink-0 font-semibold">{money(0, cur)}</span>
                  </div>
                ))}
                {priced.quote?.simplified && (
                  <p className="text-xs text-amber-700">
                    {ky
                      ? "Чоң чек: топтом акциялары колдонулган жок"
                      : "Большой чек: акции на наборы не применены"}
                  </p>
                )}
                {priced.problem && (
                  <p className="text-xs text-red-700">
                    {priced.problem === "out_of_stock"
                      ? ky ? "Кампада жетишсиз" : "Недостаточно на складе"
                      : ky ? "Чекти текшериңиз" : "Проверьте чек"}
                  </p>
                )}
                {sale && (
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
                    {methods.map((method) => (
                      <button
                        type="button"
                        key={method}
                        aria-pressed={payment === method}
                        className="rounded-lg p-2 text-sm aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:shadow-sm"
                        onClick={() => setPayment(method)}
                      >
                        {paymentLabel(method, lang)}
                      </button>
                    ))}
                  </div>
                )}
                <Field label={t("m.date")}>
                  <Input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </Field>
              </div>
              <div className="space-y-3 border-t border-black/5 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <ErrorText>{error}</ErrorText>
                {!!priced.quote?.savings && (
                  <div className="flex justify-between text-sm text-emerald-800">
                    <span>{ky ? "Үнөмдөлдү" : "Скидки"}</span>−{money(priced.quote.savings, cur)}
                  </div>
                )}
                <div className="flex justify-between text-lg font-bold">
                  <span>{totalLabel}</span>
                  {money(total, cur)}
                </div>
                <Button
                  type="submit"
                  disabled={busy || !cart.length || (sale && (!promoData || !!priced.problem))}
                  className="h-12 w-full"
                >
                  {busy ? t("a.loading") : t("a.save")}
                </Button>
              </div>
            </form>
          </div>
        )}
        {sizing && (
          <div
            className="absolute inset-0 z-10 grid place-items-center bg-black/40 p-4"
            onClick={() => setSizing(null)}
          >
            <div
              className="max-h-full w-full max-w-sm overflow-auto rounded-2xl bg-white p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between font-semibold">
                {sizing.name}
                <button
                  aria-label={t("a.cancel")}
                  onClick={() => setSizing(null)}
                >
                  <X />
                </button>
              </div>
              <p className="my-3 text-sm">
                {ky ? "Өлчөм тандаңыз" : "Выберите размер"}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {sizing.sizes.map((size) => (
                  <button
                    key={size}
                    className="rounded-xl bg-emerald-50 p-3 font-semibold hover:bg-emerald-100"
                    onClick={() => add(sizing, size)}
                  >
                    {size}
                    <span className="block text-xs font-normal">
                      {t("p.stock")} · {left(sizing, size)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
