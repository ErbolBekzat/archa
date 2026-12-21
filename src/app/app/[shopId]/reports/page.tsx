"use client";

import { useEffect, useMemo, useState } from "react";
import { ReportRow } from "@/components/report-row";
import { Insights } from "@/components/shop-insights";
import { Download } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { money, num } from "@/lib/format";
import type { MonthRow } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import { Button, Card, PageHeader, Select, Spinner } from "@/components/ui";

type ProdRow = {
  product_id: string;
  bought: number;
  sold: number;
  purchase_cost: number;
  revenue: number;
  cogs: number;
  profit: number;
};

function downloadCsv(
  name: string,
  header: string[],
  rows: (string | number)[][],
) {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const csv =
    "\uFEFF" + [header, ...rows].map((r) => r.map(esc).join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const label = (m: string) => `${m.slice(5, 7)}.${m.slice(0, 4)}`;

export default function ReportsPage() {
  const { t, lang } = useT();
  const { shop, products, stock, isOwner } = useShop();
  const [tab, setTab] = useState<"month" | "product">("month");
  const [months, setMonths] = useState<MonthRow[] | null>(null);
  const [pm, setPm] = useState("");
  const [monthly, setMonthly] = useState<{ key: string; rows: ProdRow[] }>();
  const cur = shop.currency;
  const byId = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products],
  );

  useEffect(() => {
    if (!isOwner) return;
    supabase
      .from("monthly_summary")
      .select("*")
      .eq("shop_id", shop.id)
      .order("month")
      .then(({ data }) => setMonths((data as MonthRow[]) ?? []));
  }, [shop.id, isOwner]);

  const productKey = shop.id + "/" + pm;
  const prodRows = pm
    ? monthly?.key === productKey
      ? monthly.rows
      : null
    : Object.values(stock);
  useEffect(() => {
    if (!isOwner || tab !== "product" || !pm) return;
    let active = true;
    supabase
      .from("product_monthly")
      .select("*")
      .eq("shop_id", shop.id)
      .eq("month", pm)
      .then(({ data }) => {
        if (active) setMonthly({ key: productKey, rows: data ?? [] });
      });
    return () => {
      active = false;
    };
  }, [tab, pm, shop.id, productKey, isOwner]);

  const totals = useMemo(
    () =>
      (months ?? []).reduce(
        (a, r) => ({
          bought: a.bought + Number(r.bought),
          sold: a.sold + Number(r.sold),
          purchase_cost: a.purchase_cost + Number(r.purchase_cost),
          revenue: a.revenue + Number(r.revenue),
          cogs: a.cogs + Number(r.cogs),
          profit: a.profit + Number(r.profit),
        }),
        {
          bought: 0,
          sold: 0,
          purchase_cost: 0,
          revenue: 0,
          cogs: 0,
          profit: 0,
        },
      ),
    [months],
  );

  function monthSummary(title: string, r: typeof totals, end?: number) {
    return (
      <ReportRow
        key={title}
        title={title}
        profit={money(r.profit, cur)}
        negative={r.profit < 0}
        metrics={[
          [t("r.revenue"), money(r.revenue, cur)],
          [t("r.bought"), num(r.bought)],
          [t("r.sold"), num(r.sold)],
          [t("r.purchase_cost"), money(r.purchase_cost, cur)],
          [t("r.cogs"), money(r.cogs, cur)],
          [t("r.stock_end"), money(end, cur)],
        ]}
      />
    );
  }
  const maxProfit = Math.max(
    1,
    ...(months ?? []).map((m) => Math.abs(Number(m.profit))),
  );
  const sortedProd = (prodRows ?? [])
    .filter((r) => r.bought || r.sold)
    .sort((a, b) => b.profit - a.profit);

  function exportMonths() {
    downloadCsv(
      `${shop.slug}-months.csv`,
      [
        t("m.month"),
        t("r.bought"),
        t("r.sold"),
        t("r.purchase_cost"),
        t("r.revenue"),
        t("r.cogs"),
        t("r.profit"),
        t("r.stock_end"),
      ],
      (months ?? []).map((r) => [
        label(r.month),
        r.bought,
        r.sold,
        r.purchase_cost,
        r.revenue,
        r.cogs,
        r.profit,
        r.stock_cost_end,
      ]),
    );
  }

  function exportProducts() {
    downloadCsv(
      `${shop.slug}-products-${pm || "all"}.csv`,
      [
        t("m.product"),
        t("r.bought"),
        t("r.sold"),
        t("r.revenue"),
        t("r.profit"),
        t("p.stock"),
      ],
      sortedProd.map((r) => [
        byId[r.product_id]?.name ?? "",
        r.bought,
        r.sold,
        r.revenue,
        r.profit,
        stock[r.product_id]?.stock ?? 0,
      ]),
    );
  }

  if (!isOwner)
    return (
      <>
        <PageHeader title={t("nav.reports")} />
        <Insights reports />
      </>
    );

  return (
    <div>
      <PageHeader title={t("nav.reports")} />
      <Insights reports />
      <div className="mt-8" />
      <PageHeader
        title={lang === "ky" ? "Толук отчеттор" : "Подробные отчёты"}
        actions={
          <Button
            disabled={!months || (tab === "product" && !prodRows)}
            variant="secondary"
            onClick={tab === "month" ? exportMonths : exportProducts}
          >
            <Download className="h-4 w-4" />
            {t("r.export")}
          </Button>
        }
      />
      <div className="mb-4 flex gap-1">
        {(["month", "product"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-full px-3 py-1 text-sm ${tab === k ? "bg-emerald-800 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
          >
            {t(k === "month" ? "r.by_month" : "r.by_product")}
          </button>
        ))}
      </div>

      {months === null ? (
        <Spinner />
      ) : tab === "month" ? (
        <>
          {months.length > 0 && (
            <Card className="mb-4 p-4">
              <div className="mb-2 text-xs text-stone-500">{t("r.profit")}</div>
              <div className="flex h-36 items-end gap-1 overflow-x-auto">
                {months.map((m) => (
                  <div
                    key={m.month}
                    className="flex min-w-[28px] flex-1 flex-col items-center gap-1"
                    title={`${label(m.month)}: ${money(m.profit, cur)}`}
                  >
                    <div
                      className={`w-full rounded-t ${Number(m.profit) < 0 ? "bg-red-400" : "bg-emerald-700"}`}
                      style={{
                        height: `${Math.max(2, (Math.abs(Number(m.profit)) / maxProfit) * 110)}px`,
                      }}
                    />
                    <span className="text-[10px] text-stone-500">
                      {m.month.slice(5, 7)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <>
            <Card className="divide-y divide-stone-100 lg:hidden">
              <div className="flex justify-between px-3 py-3 text-xs text-stone-500">
                <span>{t("m.month")}</span>
                {t("r.profit")}
              </div>
              {monthSummary(
                t("r.totals"),
                totals,
                months.at(-1)?.stock_cost_end,
              )}
              {[...months]
                .reverse()
                .map((r) => monthSummary(label(r.month), r, r.stock_cost_end))}
            </Card>
            <Card className="hidden lg:block overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{t("m.month")}</th>
                    <th className="num">{t("r.purchase_cost")}</th>
                    <th className="num">{t("r.revenue")}</th>
                    <th className="num">{t("r.cogs")}</th>
                    <th className="num">{t("r.profit")}</th>
                    <th className="num">{t("r.stock_end")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...months].reverse().map((r) => (
                    <tr key={r.month}>
                      <td className="whitespace-nowrap">{label(r.month)}</td>
                      <td className="num">{money(r.purchase_cost, "")}</td>
                      <td className="num">{money(r.revenue, "")}</td>
                      <td className="num">{money(r.cogs, "")}</td>
                      <td className="num font-medium text-emerald-800">
                        {money(r.profit, "")}
                      </td>
                      <td className="num">{money(r.stock_cost_end, "")}</td>
                    </tr>
                  ))}
                  <tr className="bg-stone-50 font-semibold">
                    <td>{t("r.totals")}</td>
                    <td className="num">{money(totals.purchase_cost, "")}</td>
                    <td className="num">{money(totals.revenue, "")}</td>
                    <td className="num">{money(totals.cogs, "")}</td>
                    <td className="num text-emerald-800">
                      {money(totals.profit, "")}
                    </td>
                    <td className="num">
                      {money(months.at(-1)?.stock_cost_end, "")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </Card>
          </>
        </>
      ) : (
        <>
          <Select
            className="mb-4 max-w-[12rem]"
            value={pm}
            onChange={(e) => setPm(e.target.value)}
          >
            <option value="">
              {t("m.month")}: {t("a.all")}
            </option>
            {[...months].reverse().map((m) => (
              <option key={m.month} value={m.month}>
                {label(m.month)}
              </option>
            ))}
          </Select>
          {prodRows === null ? (
            <Spinner />
          ) : (
            <>
              <Card className="divide-y divide-stone-100 lg:hidden">
                <div className="flex justify-between px-3 py-3 text-xs text-stone-500">
                  <span>{t("m.product")}</span>
                  {t("r.profit")}
                </div>
                {sortedProd.map((r, i) => (
                  <ReportRow
                    key={r.product_id}
                    title={i + 1 + ". " + (byId[r.product_id]?.name ?? "—")}
                    profit={money(r.profit, cur)}
                    negative={r.profit < 0}
                    metrics={[
                      [t("r.bought"), num(r.bought)],
                      [t("r.sold"), num(r.sold)],
                      [t("r.revenue"), money(r.revenue, cur)],
                      [t("p.stock"), num(stock[r.product_id]?.stock ?? 0)],
                    ]}
                  />
                ))}
                {!sortedProd.length && (
                  <p className="p-3 text-sm">
                    {lang === "ky" ? "Маалымат жок" : "Нет данных"}
                  </p>
                )}
              </Card>
              <Card className="hidden lg:block overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t("m.product")}</th>
                      <th className="num">{t("r.bought")}</th>
                      <th className="num">{t("r.sold")}</th>
                      <th className="num">{t("r.revenue")}</th>
                      <th className="num">{t("r.profit")}</th>
                      <th className="num">{t("p.stock")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedProd.map((r) => (
                      <tr key={r.product_id}>
                        <td>{byId[r.product_id]?.name}</td>
                        <td className="num">{num(r.bought)}</td>
                        <td className="num">{num(r.sold)}</td>
                        <td className="num">{money(r.revenue, "")}</td>
                        <td className="num font-medium text-emerald-800">
                          {money(r.profit, "")}
                        </td>
                        <td className="num">
                          {stock[r.product_id]?.stock ?? 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
