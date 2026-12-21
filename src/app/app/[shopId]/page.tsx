"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, CircleCheck, Circle, PackagePlus, ShoppingBag, Truck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { fmtDate, money, num } from "@/lib/format";
import type { Sale } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import { Card, PageHeader, Stat, Spinner } from "@/components/ui";
import { Photo, Insights } from "@/components/shop-insights";

export default function Dashboard() {
  const { t, lang } = useT();
  const ky = lang === "ky";
  const { shop, products, stock, newOrders, isOwner } = useShop();
  const base = "/app/" + shop.id + "/";
  const [recent, setRecent] = useState<Sale[] | null>();
  useEffect(() => {
    let active = true;
    supabase
      .from("sales")
      .select("*")
      .eq("shop_id", shop.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(6)
      .then(({ data }) => {
        if (active) setRecent(data);
      });
    return () => {
      active = false;
    };
  }, [shop.id, stock]);
  const current = products.filter((p) => !p.is_archived);
  const available = current.filter((p) => stock[p.id]?.stock > 0);
  const low = available.filter((p) => stock[p.id].stock <= (p.threshold ?? 3));
  const byId = new Map(products.map((p) => [p.id, p]));
  const sum = (key: "stock" | "profit" | "stock_cost" | "stock_value" | "bought" | "sold") =>
    Object.values(stock).reduce((s, r) => s + Number(r[key]), 0);
  const steps = [
    [current.length > 0, t("p.new"), base + "products?new=1"],
    [sum("bought") > 0, t("m.add_purchase"), base + "purchases?new=1"],
    [available.some((p) => p.is_published), ky ? "Товарды жарыялоо" : "Опубликовать товар", base + "products"],
    [sum("sold") > 0, t("m.add_sale"), base + "sales?new=1"],
  ] as const;
  const done = steps.filter((s) => s[0]).length;
  const actions = [
    ["sales", ky ? "Сатуу" : "Продажа", ShoppingBag],
    ["purchases", ky ? "Товар алуу" : "Поступление", Truck],
    ["products", t("p.new"), PackagePlus],
  ] as const;
  const alerts = [
    [t("d.new_orders"), newOrders, "orders"],
    [t("d.low_stock"), low.length, "products?filter=low"],
    [ky ? "Түгөндү" : "Нет в наличии", current.length - available.length, "products?filter=out"],
  ] as const;
  return (
    <>
      <PageHeader
        title={shop.name}
        actions={actions.slice(0, isOwner ? 3 : 2).map(([path, label, Icon], i) => (
          <Link
            key={path}
            href={base + path + "?new=1"}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition hover:opacity-80 ${i ? "border-stone-200 bg-white text-[#123D32]" : "border-[#123D32] bg-[#123D32] text-white"}`}
          >
            <Icon size={17} />
            {label}
          </Link>
        ))}
      />
      <div className="space-y-5">
        {isOwner && done < steps.length && (
          <section className="rounded-2xl bg-[#123D32] p-5 text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">
                {ky ? "Алгачкы кадамдар" : "Первые шаги"} · {done}/{steps.length}
              </h2>
              <div className="flex gap-4 text-sm text-emerald-100">
                <Link href={base + "settings#import"} className="hover:underline">
                  {ky ? "Excel импорттоо" : "Импорт из Excel"}
                </Link>
                <Link href={"/" + shop.slug} target="_blank" className="hover:underline">
                  {t("nav.catalog")} ↗
                </Link>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map(([complete, title, href]) => (
                <Link
                  href={href}
                  key={title}
                  className="flex items-center gap-2 rounded-xl bg-white/10 p-3 text-sm hover:bg-white/20"
                >
                  {complete ? (
                    <CircleCheck size={18} className="shrink-0 text-emerald-200" />
                  ) : (
                    <Circle size={18} className="shrink-0" />
                  )}
                  {title}
                </Link>
              ))}
            </div>
          </section>
        )}
        <Insights />
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">{ky ? "Көңүл буруңуз" : "Требует внимания"}</h2>
            {alerts.map(([title, count, path]) => (
              <Link
                key={path}
                href={base + path}
                className="flex items-center gap-3 border-b border-stone-100 py-3 text-sm hover:text-emerald-800"
              >
                <span className="flex-1">{title}</span>
                <span
                  className={`rounded-full px-3 py-1 font-semibold ${count ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}
                >
                  {count}
                </span>
                <ArrowUpRight size={16} />
              </Link>
            ))}
            {low.slice(0, 3).map((p) => (
              <Link
                key={p.id}
                href={base + "products?product=" + p.id}
                className="mt-3 flex items-center gap-3 text-sm"
              >
                <Photo product={p} />
                <span className="flex-1 truncate">{p.name}</span>
                <strong className="text-amber-700">{stock[p.id].stock}</strong>
              </Link>
            ))}
          </Card>
          <Card className="p-4">
            <div className="mb-3 flex justify-between gap-2">
              <h2 className="font-semibold">{t("d.recent_sales")}</h2>
              <Link href={base + "sales"} className="text-sm text-emerald-800">
                {t("a.open")} →
              </Link>
            </div>
            {recent === undefined ? (
              <Spinner />
            ) : recent === null ? (
              <p>{ky ? "Жүктөө катасы" : "Ошибка загрузки"}</p>
            ) : recent.length === 0 ? (
              <p className="text-sm text-stone-500">{ky ? "Сатуу боло элек" : "Продаж пока нет"}</p>
            ) : (
              recent.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-3 border-b border-stone-100 py-2 text-sm last:border-0"
                >
                  <Photo product={byId.get(s.product_id)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{byId.get(s.product_id)?.name}</p>
                    <p className="text-xs text-stone-500">
                      {fmtDate(s.date)} · ×{s.qty}
                    </p>
                  </div>
                  <strong>{money(s.revenue, shop.currency)}</strong>
                </div>
              ))
            )}
          </Card>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t("d.stock_units")} value={num(sum("stock"))} />
          <Stat label={t("d.stock_value")} value={money(sum("stock_value"), shop.currency)} />
          {isOwner && (
            <>
              <Stat label={t("d.stock_cost")} value={money(sum("stock_cost"), shop.currency)} />
              <Stat label={t("d.profit_total")} value={money(sum("profit"), shop.currency)} tone="good" />
            </>
          )}
        </div>
      </div>
    </>
  );
}
