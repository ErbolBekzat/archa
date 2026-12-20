"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { errKey, money } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import { Badge, Button, Card, PageHeader, Spinner } from "@/components/ui";

const tone = { new: "blue", confirmed: "amber", completed: "green", cancelled: "gray" } as const;
type Filter = "open" | "completed" | "cancelled" | "all";

export default function OrdersPage() {
  const { t } = useT();
  const { shop, isOwner, refresh } = useShop();
  const [filter, setFilter] = useState<Filter>("open");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    let q = supabase.from("orders").select("*, order_items(*)").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(200);
    if (filter === "open") q = q.in("status", ["new", "confirmed"]);
    else if (filter !== "all") q = q.eq("status", filter);
    const { data } = await q;
    setOrders((data as Order[]) ?? []);
  }, [shop.id, filter]);

  useEffect(() => { load(); }, [load]);

  async function act(o: Order, action: "confirm" | "complete" | "cancel" | "delete") {
    setBusy(o.id);
    let error;
    if (action === "complete") ({ error } = await supabase.rpc("complete_order", { p_order: o.id }));
    else if (action === "delete") {
      if (!confirm(t("a.confirm_delete"))) { setBusy(null); return; }
      ({ error } = await supabase.from("orders").delete().eq("id", o.id));
    } else ({ error } = await supabase.from("orders").update({ status: action === "confirm" ? "confirmed" : "cancelled" }).eq("id", o.id));
    setBusy(null);
    if (error) { alert(t(errKey(error))); return; }
    load(); refresh();
  }

  const filters: Filter[] = ["open", "completed", "cancelled", "all"];
  const filterLabel = (f: Filter) => f === "open" ? `${t("o.status.new")} / ${t("o.status.confirmed")}` : f === "all" ? t("a.all") : t(`o.status.${f}`);

  return (
    <div>
      <PageHeader title={t("nav.orders")} />
      <div className="mb-4 flex flex-wrap gap-1">
        {filters.map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-sm ${filter === f ? "bg-emerald-800 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}>
            {filterLabel(f)}
          </button>
        ))}
      </div>

      {orders === null ? <Spinner /> : orders.length === 0 ? <p className="text-sm text-stone-500">{t("o.none")}</p> : (
        <div className="grid gap-3 md:grid-cols-2">
          {orders.map((o) => {
            const digits = o.phone.replace(/\D/g, "");
            return (
              <Card key={o.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">№{o.number} · {o.customer_name}</div>
                    <div className="text-sm text-stone-600">
                      <a href={`tel:${o.phone}`} className="hover:underline">{o.phone}</a>
                      {digits.length >= 9 && <> · <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" className="text-emerald-800 hover:underline">WhatsApp</a></>}
                    </div>
                    <div className="text-xs text-stone-400">{new Date(o.created_at).toLocaleString("ru-RU")} · {t(`o.channel.${o.channel}`)}</div>
                  </div>
                  <Badge tone={tone[o.status]}>{t(`o.status.${o.status}`)}</Badge>
                </div>
                <ul className="mt-3 space-y-1 text-sm">
                  {o.order_items.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3">
                      <span>{i.product_name}{i.size && <span className="text-stone-500"> ({i.size})</span>} × {i.qty}</span>
                      <span className="tabular-nums">{money(i.qty * i.unit_price, "")}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex justify-between border-t border-stone-100 pt-2 text-sm font-semibold">
                  <span>{t("o.total")}</span><span>{money(o.total, shop.currency)}</span>
                </div>
                {o.comment && <p className="mt-2 rounded-md bg-stone-50 p-2 text-sm text-stone-600">{o.comment}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {o.status === "new" && <Button variant="secondary" disabled={busy === o.id} onClick={() => act(o, "confirm")}>{t("o.confirm")}</Button>}
                  {(o.status === "new" || o.status === "confirmed") && (
                    <>
                      <Button disabled={busy === o.id} onClick={() => act(o, "complete")}>{t("o.complete")}</Button>
                      <Button variant="ghost" disabled={busy === o.id} onClick={() => act(o, "cancel")}>{t("o.cancel")}</Button>
                    </>
                  )}
                  {o.status === "completed" && <span className="text-sm text-emerald-800">✓ {t("o.completed_note")}</span>}
                  {isOwner && o.status === "cancelled" && <Button variant="danger" disabled={busy === o.id} onClick={() => act(o, "delete")}>{t("a.delete")}</Button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
