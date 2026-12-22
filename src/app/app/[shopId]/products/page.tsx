"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight, Package, Plus, Search, Star } from "lucide-react";
import { photoUrl } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { money } from "@/lib/format";
import { useShop } from "@/components/shop-context";
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  Spinner,
} from "@/components/ui";
import ProductEditor from "./editor";

export default function ProductsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Inventory />
    </Suspense>
  );
}

function Inventory() {
  const { lang, t } = useT();
  const ky = lang === "ky";
  const { shop, products, stock, isOwner } = useShop();
  const params = useSearchParams();
  const path = usePathname();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState(params.get("filter") || "all");
  const categories = [
    ...new Set(products.flatMap((p) => (p.category ? [p.category] : []))),
  ].sort();
  const product = products.find((p) => p.id === params.get("product"));
  if (product || (isOwner && params.get("new") === "1")) {
    return (
      <ProductEditor
        key={product?.id ?? "new"}
        product={product}
        categories={categories}
      />
    );
  }

  const filters = [
    ["all", t("a.all")],
    ["available", ky ? "Бар" : "В наличии"],
    ["low", ky ? "Аз калды" : "Мало"],
    ["out", ky ? "Жок" : "Нет в наличии"],
    ["hidden", t("p.hidden")],
    ["archive", t("p.archived")],
  ];
  const query = q.trim().toLowerCase();
  const rows = products.filter((p) => {
    const n = stock[p.id]?.stock ?? 0;
    return (
      (filter === "archive") === p.is_archived &&
      (!category || p.category === category) &&
      (!query ||
        [p.name, p.barcode, p.category].some((field) =>
          field?.toLowerCase().includes(query),
        )) &&
      (filter !== "available" || n > 0) &&
      (filter !== "low" || (n > 0 && n <= (p.threshold ?? 3))) &&
      (filter !== "out" || n <= 0) &&
      (filter !== "hidden" || !p.is_published)
    );
  });
  return (
    <>
      <PageHeader
        title={t("nav.products")}
        actions={
          isOwner && (
            <Link
              href={path + "?new=1"}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-900 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-950"
            >
              <Plus size={17} />
              {t("p.new")}
            </Link>
          )
        }
      />
      {!isOwner && (
        <p className="mb-4 text-sm text-stone-500">{t("p.only_owner")}</p>
      )}
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
          />
          <Input
            type="search"
            className="pl-10!"
            placeholder={ky ? "Аты же штрихкод" : "Название или штрихкод"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {categories.length > 0 && (
          <Select
            aria-label={t("p.category")}
            className="max-w-[34%] sm:max-w-60"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">
              {ky ? "Бардык категориялар" : "Все категории"}
            </option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        )}
      </div>
      <div className="flex gap-1.5 overflow-x-auto py-4">
        {filters.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            className="shrink-0 rounded-full border border-stone-200 bg-white px-3 py-2 text-sm aria-pressed:border-emerald-900 aria-pressed:bg-emerald-900 aria-pressed:text-white"
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <Card className="divide-y divide-stone-100 overflow-hidden">
        <div className="hidden grid-cols-[1fr_18%_18%_15%_24px] gap-3 bg-emerald-50 px-4 py-3 text-right text-xs font-semibold text-emerald-900 md:grid">
          <span className="text-left">
            {t("p.name")} · {rows.length}
          </span>
          <span>{t("p.cost")}</span>
          <span>{t("p.price")}</span>
          <span>{t("p.stock")}</span>
        </div>
        {rows.map((p) => {
          const n = stock[p.id]?.stock ?? 0;
          return (
            <Link
              key={p.id}
              href={path + "?product=" + p.id}
              className="grid grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-2 p-3 text-sm transition-colors hover:bg-emerald-50/50 md:grid-cols-[minmax(0,1fr)_18%_18%_15%_24px] md:gap-3 md:px-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid size-13 shrink-0 place-items-center overflow-hidden rounded-xl bg-stone-100 text-stone-400">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.photos[0] ? (
                    <img
                      src={photoUrl(p.photos[0])}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : (
                    <Package size={22} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate font-semibold">
                    {p.featured && (
                      <Star
                        size={13}
                        className="mr-1 inline fill-amber-400 text-amber-500"
                      />
                    )}
                    {p.name}
                  </div>
                  <div className="truncate text-xs text-stone-500">
                    {[!p.is_published && t("p.hidden"), p.category, p.barcode]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  <div className="mt-0.5 font-medium md:hidden">
                    {money(p.price, shop.currency)}
                  </div>
                </div>
              </div>
              <span className="hidden text-right tabular-nums text-stone-500 md:block">
                {money(p.unit_cost, shop.currency)}
              </span>
              <span className="hidden text-right font-semibold tabular-nums md:block">
                {money(p.price, shop.currency)}
              </span>
              <div className="text-right">
                <Badge
                  tone={
                    n <= 0 ? "red" : n <= (p.threshold ?? 3) ? "amber" : "green"
                  }
                >
                  {n} {ky ? "даана" : "шт."}
                </Badge>
              </div>
              <ChevronRight size={16} className="text-stone-400" />
            </Link>
          );
        })}
        {!rows.length && (
          <div className="space-y-3 py-12 text-center text-sm text-stone-500">
            <Package className="mx-auto" />
            <p>
              {products.length
                ? ky
                  ? "Эч нерсе табылган жок"
                  : "Ничего не найдено"
                : ky
                  ? "Азырынча товар жок"
                  : "Товаров пока нет"}
            </p>
            {!!products.length && (
              <Button
                variant="secondary"
                onClick={() => {
                  setQ("");
                  setCategory("");
                  setFilter("all");
                }}
              >
                {ky ? "Чыпкаларды тазалоо" : "Сбросить фильтры"}
              </Button>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
