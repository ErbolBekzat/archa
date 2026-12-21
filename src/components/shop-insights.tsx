"use client";

import { useEffect, useState } from "react";
import { ReportRow } from "./report-row";
import { Package } from "lucide-react";
import { useShop } from "./shop-context";
import { Card, Spinner } from "./ui";
import { useT } from "@/lib/i18n";
import { fmtDate, money, num, today } from "@/lib/format";
import { photoUrl, supabase } from "@/lib/supabase";
import type { Product, Sale } from "@/lib/types";

export function Photo({ product }: { product?: Product }) {
  const photo = product?.photos[0];
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl(photo)}
      alt=""
      loading="lazy"
      className="size-10 shrink-0 rounded-xl object-cover"
    />
  ) : (
    <Package className="size-10 shrink-0 rounded-xl bg-stone-100 p-2.5 text-stone-500" />
  );
}

const day = 86400000;
const shift = (iso: string, n: number) =>
  new Date(Date.parse(iso) + n * day).toISOString().slice(0, 10);
const empty = () => ({ revenue: 0, profit: 0, sold: 0 });
type Totals = ReturnType<typeof empty>;
function add(a: Totals, s: Sale) {
  a.revenue += Number(s.revenue);
  a.profit += Number(s.profit);
  a.sold += Number(s.qty);
  return a;
}
const margin = (a: Totals) =>
  a.revenue ? num((100 * a.profit) / a.revenue) + "%" : "—";

function Breakdown({ rows }: { rows: Sale[] }) {
  const { products, stock, shop } = useShop();
  const { lang, t } = useT();
  const ky = lang === "ky";
  const byProduct = new Map<string, Totals>();
  for (const s of rows)
    byProduct.set(s.product_id, add(byProduct.get(s.product_id) ?? empty(), s));
  const categories = new Map<string, Totals>();
  const items = products.map((p) => {
    const sum = byProduct.get(p.id) ?? empty();
    const name = p.category || (ky ? "Категориясыз" : "Без категории");
    if (byProduct.has(p.id)) {
      const c = categories.get(name) ?? empty();
      categories.set(name, {
        sold: c.sold + sum.sold,
        profit: c.profit + sum.profit,
        revenue: c.revenue + sum.revenue,
      });
    }
    return { p, ...sum, left: stock[p.id]?.stock ?? 0 };
  });
  const sold = items.filter((a) => a.sold > 0);
  const inventory = items.filter((a) => !a.p.is_archived && a.left > 0);
  const lists = [
    [
      ky ? "Эң көп сатылган" : "Лидеры продаж",
      [...sold].sort((a, b) => b.sold - a.sold),
      "sold",
    ],
    [
      ky ? "Эң пайдалуу" : "Лидеры по прибыли",
      sold.sort((a, b) => b.profit - a.profit),
      "profit",
    ],
    [
      ky ? "Сатылган жок · калдык" : "Без продаж · остаток",
      inventory.filter((a) => !a.sold).sort((a, b) => b.left - a.left),
      "left",
    ],
    [
      t("d.low_stock"),
      inventory
        .filter((a) => a.left <= (a.p.threshold ?? 3))
        .sort((a, b) => a.left - b.left),
      "left",
    ],
  ] as const;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {lists.map(([title, data, key]) => (
          <Card key={title} className="min-w-0 p-4">
            <h3 className="mb-3 font-semibold">{title}</h3>
            {!data.length && (
              <p className="text-sm text-stone-500">
                {ky ? "Маалымат жок" : "Нет позиций"}
              </p>
            )}
            <div className="max-h-72 divide-y divide-stone-100 overflow-auto">
              {data.map((a) => (
                <div
                  key={a.p.id}
                  className="flex items-center gap-3 py-2 text-sm"
                >
                  <Photo product={a.p} />
                  <span className="min-w-0 flex-1 truncate" title={a.p.name}>
                    {a.p.name}
                  </span>
                  <strong>
                    {key === "profit"
                      ? money(a.profit, shop.currency)
                      : num(a[key]) + (ky ? " даана" : " шт.")}
                  </strong>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
      {categories.size > 0 && (
        <>
          <Card className="divide-y divide-stone-100 lg:hidden">
            <div className="flex justify-between px-3 py-3 text-xs text-stone-500">
              <span>Категория</span>
              {t("m.profit")}
            </div>
            {Array.from(categories)
              .sort((a, b) => b[1].revenue - a[1].revenue)
              .map(([name, v]) => (
                <ReportRow
                  key={name}
                  title={name}
                  profit={money(v.profit, shop.currency)}
                  negative={v.profit < 0}
                  metrics={[
                    [t("r.sold"), num(v.sold)],
                    [t("m.revenue"), money(v.revenue, shop.currency)],
                    ["Маржа", margin(v)],
                  ]}
                />
              ))}
          </Card>
          <Card className="hidden lg:block overflow-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Категория</th>
                  {[t("r.sold"), t("m.revenue"), t("m.profit"), "Маржа"].map(
                    (v) => (
                      <th key={v} className="num">
                        {v}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {Array.from(categories)
                  .sort((a, b) => b[1].revenue - a[1].revenue)
                  .map(([name, v]) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td className="num">{num(v.sold)}</td>
                      <td className="num">{money(v.revenue, shop.currency)}</td>
                      <td className="num">{money(v.profit, shop.currency)}</td>
                      <td className="num">{margin(v)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </>
  );
}

function Chart({
  rows,
  start,
  days,
}: {
  rows: Sale[];
  start: string;
  days: number;
}) {
  const { shop, isOwner } = useShop();
  const { lang, t } = useT();
  const [hover, setHover] = useState<number | null>(null);
  const width = Math.ceil(days / 31);
  const bins = Array.from({ length: Math.ceil(days / width) }, (_, i) => ({
    ...empty(),
    from: shift(start, i * width),
    to: shift(start, Math.min(days, (i + 1) * width) - 1),
  }));
  for (const s of rows)
    add(
      bins[Math.floor((Date.parse(s.date) - Date.parse(start)) / day / width)],
      s,
    );
  const metrics = isOwner
    ? (["revenue", "profit"] as const)
    : (["revenue"] as const);
  const values = bins.flatMap((b) => metrics.map((k) => b[k]));
  const high = Math.max(0, ...values),
    low = Math.min(0, ...values);
  const scale = 100 / (high - low || 1);
  const active = hover !== null ? bins[hover] : null;
  function hint(b: (typeof bins)[number]) {
    return [
      fmtDate(b.from) + (width > 1 ? " – " + fmtDate(b.to) : ""),
      ...metrics.map((k) => t("m." + k) + " " + money(b[k], shop.currency)),
    ].join(" · ");
  }
  return (
    <div className="mt-5">
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-stone-600">
        {metrics.map((k) => (
          <span key={k} className="flex items-center gap-2">
            <span
              className={`size-2.5 rounded-full ${k === "revenue" ? "bg-[#123D32]" : "bg-[#59bf9a]"}`}
            />
            {t("m." + k)}
          </span>
        ))}
        <span className="ml-auto">{shop.currency}</span>
      </div>
      {!rows.length ? (
        <p className="py-7 text-center text-sm text-stone-500">
          {lang === "ky"
            ? "Бул мезгилде сатуу болгон жок"
            : "За этот период продаж нет"}
        </p>
      ) : (
        <>
          <div className="relative ml-14 flex h-36">
            {Array.from(new Set([high, high / 2, 0, low])).map((n) => (
              <div
                key={n}
                className="pointer-events-none absolute w-full border-t border-dashed border-stone-200"
                style={{ bottom: (n - low) * scale + "%" }}
              >
                <span className="absolute right-full -translate-y-1/2 pr-2 text-[10px] whitespace-nowrap text-stone-500">
                  {n.toLocaleString("ru-RU", {
                    notation: "compact",
                    maximumFractionDigits: 1,
                  })}
                </span>
              </div>
            ))}
            {bins.map((b, i) => (
              <button
                key={b.from}
                aria-label={hint(b)}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={() => setHover(i)}
                className="relative flex flex-1 justify-center gap-[3%] hover:bg-emerald-50/60"
              >
                {metrics.map((k) => (
                  <span key={k} className="relative h-full w-[39%] max-w-12">
                    <span
                      className={`absolute inset-x-0 rounded-sm ${k === "revenue" ? "bg-[#123D32]" : "bg-[#59bf9a]"}`}
                      style={{
                        height: Math.abs(b[k]) * scale + "%",
                        bottom: (Math.min(0, b[k]) - low) * scale + "%",
                      }}
                    />
                  </span>
                ))}
                {i % Math.ceil(bins.length / 5) === 0 && (
                  <span className="absolute top-full mt-1 text-[10px] text-stone-500">
                    {fmtDate(b.from).slice(0, 5)}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div
            className="mt-7 min-h-4 text-center text-xs text-stone-600"
            aria-live="polite"
          >
            {active ? hint(active) : ""}
          </div>
        </>
      )}
    </div>
  );
}

export function Insights({ reports = false }: { reports?: boolean }) {
  const { shop, isOwner, stock } = useShop();
  const { lang, t } = useT();
  const ky = lang === "ky";
  const now = today();
  const [period, setPeriod] = useState(reports ? 2 : 1);
  const [from, setFrom] = useState(now.slice(0, 7) + "-01");
  const [to, setTo] = useState(now);
  const start = [now, shift(now, -6), now.slice(0, 7) + "-01", from][period];
  const end = period === 3 ? to : now;
  const days = (Date.parse(end) - Date.parse(start)) / day + 1;
  const valid = days > 0 && start >= "0001-01-01" && end <= now;
  const prev = valid ? shift(start, -days) : "";
  const key = [shop.id, prev, end].join("/");
  const [result, setResult] = useState<{ key: string; sales: Sale[] | null }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    async function fetchSales() {
      const sales: Sale[] = [];
      for (let i = 0; !cancelled; i += 500) {
        const { data, error } = await supabase
          .from("sales")
          .select("*")
          .eq("shop_id", shop.id)
          .gte("date", prev)
          .lte("date", end)
          .order("date")
          .order("id")
          .range(i, i + 499);
        if (cancelled) return;
        if (error) {
          setResult({ key, sales: null });
          return;
        }
        sales.push(...data);
        if (data.length < 500) break;
      }
      if (!cancelled) setResult({ key, sales });
    }
    void fetchSales();
    return () => {
      cancelled = true;
    };
  }, [shop.id, prev, end, valid, key, retry, stock]);
  const all = result?.key === key ? result.sales : undefined;
  const rows = all?.filter((s) => s.date >= start) ?? [];
  const previous = all?.filter((s) => s.date < start) ?? [];
  function metrics(sales: Sale[]) {
    const total = sales.reduce(add, empty());
    const tickets = new Set(sales.map((s) => s.ticket ?? s.order_id ?? s.id))
      .size;
    return [
      total.revenue,
      ...(isOwner ? [total.profit] : []),
      total.sold,
      tickets ? total.revenue / tickets : 0,
    ];
  }
  const before = metrics(previous);
  const titles = [
    t("m.revenue"),
    ...(isOwner ? [t("m.profit")] : []),
    t("r.sold"),
    ky ? "Орточо чек" : "Средний чек",
  ];
  const options = ky
    ? ["Бүгүн", "7 күн", "Ай", "Мезгил"]
    : ["Сегодня", "7 дней", "Месяц", "Период"];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{ky ? "Сатуулар" : "Продажи"}</h2>
        <div className="flex max-w-full flex-wrap rounded-xl bg-stone-200/65 p-1">
          {options.map((o, i) => (
            <button
              key={o}
              onClick={() => setPeriod(i)}
              aria-pressed={period === i}
              className={`rounded-lg px-2 py-2 text-xs font-medium sm:px-4 sm:text-sm ${period === i ? "bg-white text-[#123D32] shadow-sm" : "text-stone-600"}`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>
      {period === 3 && (
        <div className="flex flex-wrap justify-end gap-2 text-sm">
          <input
            aria-label={ky ? "Башталышы" : "Начало"}
            type="date"
            className="rounded-lg border border-stone-300 bg-white p-2"
            max={now}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <input
            aria-label={ky ? "Аягы" : "Конец"}
            type="date"
            className="rounded-lg border border-stone-300 bg-white p-2"
            min={from}
            max={now}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      )}
      {!valid ? (
        <p role="alert">{ky ? "Күндөрдү текшериңиз" : "Проверьте даты"}</p>
      ) : all === undefined ? (
        <Spinner />
      ) : all === null ? (
        <button
          className="text-red-700 underline"
          onClick={() => setRetry(retry + 1)}
        >
          {ky ? "Ката. Кайталоо" : "Ошибка загрузки. Повторить"}
        </button>
      ) : (
        <>
          <Card className="p-4 sm:p-5">
            <div
              className={`grid grid-cols-2 gap-4 ${isOwner ? "lg:grid-cols-4" : "sm:grid-cols-3"}`}
            >
              {metrics(rows).map((n, i) => {
                const diff = n - before[i];
                const amount =
                  i === titles.length - 2 ? num(n) : money(n, shop.currency);
                return (
                  <div key={i}>
                    <div className="text-xs font-medium text-stone-500">
                      {titles[i]}
                    </div>
                    <div className="my-1 text-lg font-semibold tracking-tight text-[#123D32] tabular-nums sm:text-xl">
                      {amount}
                    </div>
                    <span
                      className={`text-xs font-medium ${diff > 0 ? "text-emerald-700" : diff < 0 ? "text-red-700" : "text-stone-500"}`}
                    >
                      {before[i]
                        ? (diff > 0 ? "+" : "") +
                          num((diff / Math.abs(before[i])) * 100) +
                          "%"
                        : diff
                          ? ky
                            ? "Мурун 0"
                            : "Было 0"
                          : "0%"}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-stone-500">
              {fmtDate(start)} – {fmtDate(end)} ·{" "}
              {ky ? "салыштыруу" : "сравнение с"} {fmtDate(prev)} –{" "}
              {fmtDate(shift(start, -1))}
            </p>
            <Chart rows={rows} start={start} days={days} />
            {isOwner && (
              <p className="text-sm font-medium text-[#123D32]">
                Маржа · {margin(rows.reduce(add, empty()))}
              </p>
            )}
          </Card>
          {reports && isOwner && <Breakdown rows={rows} />}
        </>
      )}
    </section>
  );
}
