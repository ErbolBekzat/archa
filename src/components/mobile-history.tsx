"use client";

import { useState } from "react";
import { ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import { money, num, fmtDate } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Product, Sale } from "@/lib/types";
import { Button, Card, Input, Modal, Select } from "./ui";
import { Photo } from "./shop-insights";
import { paymentLabel } from "./register";

export function HistoryFilters({
  month,
  months,
  setMonth,
  products,
  product,
  setProduct,
}: {
  month: string;
  months: string[];
  setMonth: (value: string) => void;
  products: Product[];
  product: string;
  setProduct: (value: string) => void;
}) {
  const { t, lang } = useT();
  const [open, show] = useState(false);
  const [query, search] = useState("");
  const selected = products.find((p) => p.id === product);
  const results = products.filter((p) =>
    [p.name, p.barcode, p.category].some((v) =>
      v?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  const choose = (id: string) => {
    setProduct(id);
    show(false);
    search("");
  };
  const date = new Intl.DateTimeFormat(lang, {
    month: "short",
    year: "numeric",
  });
  return (
    <div className="mb-3 grid grid-cols-2 gap-2 lg:hidden">
      <Select
        aria-label={t("m.month")}
        value={month}
        onChange={(e) => setMonth(e.target.value)}
      >
        <option value="">
          {lang === "ky" ? "Бардык айлар" : "Все месяцы"}
        </option>
        {months.map((m) => (
          <option key={m} value={m}>
            {date.format(new Date(m + "-01T12:00:00"))}
          </option>
        ))}
      </Select>
      <Button
        variant="secondary"
        className="min-w-0"
        onClick={() => show(true)}
      >
        <SlidersHorizontal size={16} className="shrink-0" />
        <span className="truncate">{selected?.name ?? t("nav.products")}</span>
      </Button>
      {selected && (
        <button
          className="col-span-2 rounded-lg bg-emerald-50 px-3 py-2 text-left text-sm text-emerald-900 wrap-anywhere"
          onClick={() => choose("")}
        >
          {selected.name} · {lang === "ky" ? "Тазалоо" : "Сбросить"} ×
        </button>
      )}
      <Modal
        title={t("m.choose_product")}
        open={open}
        onClose={() => show(false)}
      >
        <div className="relative">
          <Search size={17} className="absolute left-3 top-3 text-stone-500" />
          <Input
            type="search"
            className="pl-10"
            value={query}
            aria-label={t("a.search")}
            placeholder={t("a.search")}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="mt-2 max-h-[55dvh] divide-y divide-stone-100 overflow-auto">
          <button
            className="min-h-12 w-full text-left font-medium text-emerald-800"
            onClick={() => choose("")}
          >
            {t("a.all")}
          </button>
          {results.map((p) => (
            <button
              key={p.id}
              aria-pressed={product === p.id}
              className="flex w-full items-center gap-3 py-2 text-left text-sm wrap-anywhere aria-pressed:bg-emerald-50"
              onClick={() => choose(p.id)}
            >
              <Photo product={p} />
              {p.name}
            </button>
          ))}
          {!results.length && (
            <p className="py-4 text-sm">
              {lang === "ky" ? "Табылган жок" : "Ничего не найдено"}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}

export function MobileHistory({
  rows,
  sale,
  byId,
  cur,
  totals,
  edit,
  remove,
}: {
  rows: Sale[];
  sale: boolean;
  byId: Record<string, Product>;
  cur: string;
  totals: { qty: number; revenue: number; profit: number; cost: number };
  edit?: (row: Sale) => void;
  remove?: (id: string) => Promise<boolean>;
}) {
  const { lang, t } = useT();
  const [detail, select] = useState<Sale | null>(null);
  const [deleting, setDeleting] = useState(false);
  const groups = new Map<string, Sale[]>();
  for (const r of rows) {
    if (!groups.has(r.date)) groups.set(r.date, []);
    groups.get(r.date)!.push(r);
  }
  const date = new Intl.DateTimeFormat(lang, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const amount = (r: Sale) =>
    money(sale ? r.revenue : r.unit_cost * r.qty, cur);
  const profit = (n: number) => (
    <span className={n < 0 ? "text-red-700" : "text-emerald-800"}>
      {n > 0 ? "+" : ""}
      {money(n, cur)}
    </span>
  );
  const fields = detail
    ? ([
        [t("m.date"), fmtDate(detail.date)],
        [t("p.sizes"), detail.size],
        [t("m.qty"), num(detail.qty)],
        [t("m.unit_cost"), money(detail.unit_cost, cur)],
        ...(sale
          ? [
              [t("m.unit_price"), money(detail.unit_price, cur)],
              [t("m.discount"), num(detail.discount * 100)],
              [
                lang === "ky" ? "Төлөм" : "Оплата",
                detail.payment && paymentLabel(detail.payment, lang),
              ],
            ]
          : []),
        [t("m.note"), detail.note],
        [t(sale ? "m.revenue" : "m.total_cost"), amount(detail)],
        ...(sale ? [[t("m.profit"), profit(detail.profit)]] : []),
      ] as const)
    : [];
  return (
    <div className="text-sm tabular-nums wrap-anywhere lg:hidden">
      <Card className="p-4">
        <div className="flex flex-wrap justify-between gap-1 text-xs text-stone-500">
          <span>{t(sale ? "m.revenue" : "m.total_cost")}</span>
          <span>{t("m.count", { n: rows.length })}</span>
        </div>
        <strong className="mt-1 block text-2xl tracking-tight">
          {money(sale ? totals.revenue : totals.cost, cur)}
        </strong>
        <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-stone-100 pt-3">
          {sale && (
            <div>
              <div className="text-xs text-stone-500">{t("m.profit")}</div>
              <b>{profit(totals.profit)}</b>
            </div>
          )}
          <div>
            <div className="text-xs text-stone-500">
              {t(sale ? "r.sold" : "r.bought")}
            </div>
            <b>{num(totals.qty)}</b>
          </div>
        </div>
      </Card>
      {!rows.length && (
        <p className="py-8 text-center text-stone-500">
          {lang === "ky" ? "Жазуулар жок" : "Нет записей"}
        </p>
      )}
      {[...groups].map(([day, items]) => (
        <section key={day}>
          <h2 className="mt-5 mb-2 flex flex-wrap items-baseline justify-between gap-1 font-semibold">
            {date.format(new Date(day + "T12:00:00"))}
            <span className="text-xs font-normal text-stone-500">
              {t("m.count", { n: items.length })}
            </span>
          </h2>
          <Card className="divide-y divide-stone-100">
            {items.map((r) => (
              <button
                key={r.id}
                className="flex w-full items-center gap-2 px-3 py-3 text-left active:bg-emerald-50"
                onClick={() => select(r)}
              >
                <Photo product={byId[r.product_id]} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 font-medium">
                    {byId[r.product_id]?.name ?? "—"} {r.size}
                    <ChevronRight
                      size={15}
                      className="shrink-0 text-stone-400"
                    />
                  </span>
                  <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-1">
                    <span className="text-xs text-stone-500">
                      {num(r.qty)} ×{" "}
                      {money(sale ? r.unit_price : r.unit_cost, "")}{" "}
                      {sale && r.discount > 0 && (
                        <span className="rounded bg-amber-50 px-1 text-amber-800">
                          −{num(r.discount * 100)}%
                        </span>
                      )}
                    </span>
                    <strong className="ml-auto">{amount(r)}</strong>
                  </span>
                  {sale && (
                    <span className="block text-right text-xs">
                      <span className="sr-only">{t("m.profit")}</span>
                      {profit(r.profit)}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </Card>
        </section>
      ))}
      <Modal
        open={!!detail}
        title={detail ? (byId[detail.product_id]?.name ?? "—") : ""}
        onClose={() => select(null)}
      >
        {detail && (
          <>
            <dl className="divide-y divide-stone-100">
              {fields.map(
                ([label, value]) =>
                  value != null &&
                  value !== "" && (
                    <div
                      key={String(label)}
                      className="flex flex-wrap justify-between gap-2 py-2"
                    >
                      <dt className="text-stone-500">{label}</dt>
                      <dd className="ml-auto font-medium">{value}</dd>
                    </div>
                  ),
              )}
            </dl>
            {edit && remove && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button
                  disabled={deleting}
                  onClick={() => {
                    select(null);
                    edit(detail);
                  }}
                >
                  {t("a.edit")}
                </Button>
                <Button
                  disabled={deleting}
                  variant="danger"
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      if (await remove(detail.id)) select(null);
                    } finally {
                      setDeleting(false);
                    }
                  }}
                >
                  {t("a.delete")}
                </Button>
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
