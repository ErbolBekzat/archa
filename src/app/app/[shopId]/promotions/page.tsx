"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import type { PromotionRow } from "@/lib/shop-pricing";
import { useShop } from "@/components/shop-context";
import { PageHeader, Spinner } from "@/components/ui";
import { CollectionsEditor, type Collection } from "@/components/collections-editor";
import { PromotionsEditor, type PromoStats } from "@/components/promotions-editor";

export default function PromotionsPage() {
  const { lang } = useT();
  const ky = lang === "ky";
  const { shop } = useShop();
  const [tab, setTab] = useState<"promos" | "collections">("promos");
  const [data, setData] = useState<{
    promos: PromotionRow[];
    stats: PromoStats[];
    usage: Record<string, number>;
    collections: Collection[];
  } | null>(null);

  const load = useCallback(async () => {
    const [p, s, u, c, i] = await Promise.all([
      supabase.from("promotions").select("*").eq("shop_id", shop.id).order("sort_rank").order("created_at", { ascending: false }),
      supabase.from("promotion_stats").select("*").eq("shop_id", shop.id),
      supabase.from("promotion_usage").select("promo_id, uses"),
      supabase.from("collections").select("id, name").eq("shop_id", shop.id).order("sort_rank").order("created_at"),
      supabase.from("collection_items").select("collection_id, product_id, position").eq("shop_id", shop.id).order("position"),
    ]);
    const items = (i.data ?? []) as { collection_id: string; product_id: string }[];
    setData({
      promos: (p.data ?? []) as PromotionRow[],
      stats: (s.data ?? []) as PromoStats[],
      usage: Object.fromEntries(((u.data ?? []) as { promo_id: string; uses: number }[]).map((x) => [x.promo_id, Number(x.uses)])),
      collections: ((c.data ?? []) as { id: string; name: string }[]).map((col) => ({
        ...col,
        products: items.filter((x) => x.collection_id === col.id).map((x) => x.product_id),
      })),
    });
  }, [shop.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const tabs = [
    ["promos", ky ? "Акциялар" : "Акции"],
    ["collections", ky ? "Топтомдор" : "Подборки"],
  ] as const;

  return (
    <div>
      <PageHeader title={ky ? "Акциялар жана топтомдор" : "Акции и подборки"} />
      <div className="mb-4 flex gap-1">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-full px-3 py-1 text-sm ${tab === key ? "bg-emerald-800 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!data ? (
        <Spinner />
      ) : tab === "promos" ? (
        <PromotionsEditor {...data} reload={load} />
      ) : (
        <CollectionsEditor collections={data.collections} promos={data.promos} reload={load} />
      )}
    </div>
  );
}
