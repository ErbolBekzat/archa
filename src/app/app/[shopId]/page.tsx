"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { fmtDate, money, num, today } from "@/lib/format";
import type { MonthRow, Sale } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import { Card, PageHeader, Stat } from "@/components/ui";

export default function Dashboard() {
  const { t } = useT();
  const { shop, products, stock, newOrders } = useShop();
  const [month, setMonth] = useState<MonthRow | null>(null);
  const [recent, setRecent] = useState<Sale[]>([]);
  const cur = shop.currency;

  useEffect(() => {
    const m = today().slice(0, 7) + "-01";
    supabase.from("monthly_summary").select("*").eq("shop_id", shop.id).eq("month", m).maybeSingle()
      .then(({ data }) => setMonth(data as MonthRow | null));
    supabase.from("sales").select("*").eq("shop_id", shop.id).order("date", { ascending: false })
      .order("created_at", { ascending: false }).limit(8)
      .then(({ data }) => setRecent((data as Sale[]) ?? []));
  }, [shop.id]);

  const totals = useMemo(() => {
    let units = 0, cost = 0, value = 0, profit = 0;
    for (const s of Object.values(stock)) {
      units += s.stock; cost += Number(s.stock_cost); value += Number(s.stock_value); profit += Number(s.profit);
    }
    return { units, cost, value, profit };
  }, [stock]);

  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const low = products
    .filter((p) => !p.is_archived && (stock[p.id]?.stock ?? 0) > 0 && (stock[p.id]?.stock ?? 0) <= 2)
    .slice(0, 8);

  return (
    <div>
      <PageHeader title={shop.name} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label={t("d.revenue_month")} value={money(month?.revenue, cur)} />
        <Stat label={t("d.profit_month")} value={money(month?.profit, cur)} tone="good" />
        <Stat label={t("d.profit_total")} value={money(totals.profit, cur)} tone="good" />
        <Stat label={t("d.stock_units")} value={num(totals.units)} />
        <Stat label={t("d.stock_cost")} value={money(totals.cost, cur)} />
        <Stat label={t("d.stock_value")} value={money(totals.value, cur)} />
      </div>

      {products.length === 0 && (
        <Card className="mt-6 p-5 text-sm text-stone-600">
          {t("d.empty")} <Link className="text-emerald-800 underline" href={`/app/${shop.id}/settings`}>{t("nav.settings")}</Link>
        </Card>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <h2 className="font-medium">{t("d.recent_sales")}</h2>
            <Link href={`/app/${shop.id}/sales`} className="text-sm text-emerald-800">{t("a.open")} →</Link>
          </div>
          <table className="tbl">
            <tbody>
              {recent.map((s) => (
                <tr key={s.id}>
                  <td className="text-stone-500">{fmtDate(s.date)}</td>
                  <td>{byId[s.product_id]?.name}</td>
                  <td className="num">×{s.qty}</td>
                  <td className="num">{money(s.revenue, "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <div className="space-y-4">
          <Link href={`/app/${shop.id}/orders`}>
            <Card className="flex items-center justify-between p-4 hover:border-emerald-700/40">
              <span className="font-medium">{t("d.new_orders")}</span>
              <span className={`text-xl font-semibold ${newOrders ? "text-emerald-800" : "text-stone-400"}`}>{newOrders}</span>
            </Card>
          </Link>
          <Card>
            <h2 className="border-b border-stone-100 px-4 py-3 font-medium">{t("d.low_stock")}</h2>
            <table className="tbl">
              <tbody>
                {low.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="num font-medium text-amber-700">{stock[p.id]?.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      </div>
    </div>
  );
}
