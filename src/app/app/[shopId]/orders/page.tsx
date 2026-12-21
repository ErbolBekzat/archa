"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { errKey, money } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Input,
  PageHeader,
  Spinner,
} from "@/components/ui";

const tone = {
  new: "blue",
  confirmed: "amber",
  ready: "green",
  delivery: "blue",
  completed: "green",
  cancelled: "gray",
} as const;
type Status = Order["status"];
type Filter = "open" | Status | "all";
const stages = Object.keys(tone) as Status[];
const filters: Filter[] = ["open", ...stages, "all"];
const active = (order: Order) =>
  !["completed", "cancelled"].includes(order.status);

export default function OrdersPage() {
  const { t, lang } = useT();
  const ky = lang === "ky";
  const { shop, isOwner, refresh, stock } = useShop();
  const [filter, setFilter] = useState<Filter>("open");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) setError(t(errKey(error)));
    setOrders((data as Order[]) ?? []);
  }, [shop.id, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function reload() {
    setBusy(true);
    setError("");
    await Promise.all([load(), refresh()]);
    setBusy(false);
  }

  async function act(order: Order, action: Status | "delete") {
    if (
      action === "cancelled" &&
      !confirm(`${t("o.cancel")} №${order.number}?`)
    )
      return;
    if (action === "delete" && !confirm(t("a.confirm_delete"))) return;
    setBusy(true);
    setError("");
    const { error } =
      action === "completed"
        ? await supabase.rpc("complete_order", { p_order: order.id })
        : action === "delete"
          ? await supabase
              .from("orders")
              .delete()
              .eq("id", order.id)
              .eq("status", "cancelled")
          : await supabase
              .from("orders")
              .update({ status: action })
              .eq("id", order.id)
              .eq("status", order.status);
    if (error) {
      setError(t(errKey(error)));
      setBusy(false);
      return;
    }
    await reload();
    if (
      action === "delete" ||
      (filter === "open" && ["completed", "cancelled"].includes(action)) ||
      (filter !== "all" && filter !== "open")
    )
      setSelected("");
  }

  const label = (f: Filter) => {
    if (f === "open") return ky ? "Иште" : "В работе";
    if (f === "all") return t("a.all");
    if (f === "ready") return ky ? "Даяр" : "Готов";
    if (f === "delivery") return ky ? "Жолдо" : "В доставке";
    return t(`o.status.${f}`);
  };
  const date = (value: string) =>
    new Date(value).toLocaleString(ky ? "ky-KG" : "ru-RU", {
      dateStyle: "short",
      timeStyle: "short",
    });
  const query = search.trim().toLowerCase();
  const results = (orders ?? []).filter((o) =>
    [
      `№${o.number}`,
      o.customer_name,
      o.phone,
      ...o.order_items.map((i) => i.product_name),
    ].some((value) => value.toLowerCase().includes(query)),
  );
  const matching = (f: Filter) =>
    results.filter(
      (o) => f === "all" || (f === "open" ? active(o) : o.status === f),
    );
  const visible = matching(filter);
  const o = visible.find((item) => item.id === selected) ?? visible[0];
  const digits =
    o?.phone.replace(/\D/g, "").replace(/^0(?=\d{9}$)/, "996") ?? "";
  const timeline: Record<string, string> = o
    ? { new: o.created_at, ...o.timeline }
    : {};

  return (
    <div>
      <PageHeader
        title={t("nav.orders")}
        actions={
          <Button variant="secondary" disabled={busy} onClick={reload}>
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} />
            {ky ? "Жаңылоо" : "Обновить"}
          </Button>
        }
      />
      <div className="relative mb-3">
        <Search
          className="absolute top-1/2 left-3 -translate-y-1/2 text-stone-400"
          size={17}
        />
        <Input
          type="search"
          className="pl-10!"
          placeholder={
            ky
              ? "Номер, кардар, телефон же товар"
              : "Номер заказа, клиент, телефон или товар"
          }
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setSelected("");
          }}
        />
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              setSelected("");
            }}
            className={`rounded-full px-3 py-2 text-sm font-medium ${filter === f ? "bg-emerald-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-emerald-50"}`}
          >
            {label(f)}{" "}
            <span className="ml-1 text-xs opacity-75">
              {matching(f).length}
            </span>
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      {orders?.length === 1000 && (
        <p className="mb-3 text-sm text-stone-500">
          {ky ? "Акыркы 1000 буйрутма" : "Показаны последние 1000 заказов"}
        </p>
      )}
      {orders === null ? (
        <Spinner />
      ) : !o ? (
        <Card className="p-10 text-center text-sm text-stone-500">
          {query
            ? ky
              ? "Эч нерсе табылган жок"
              : "Ничего не найдено"
            : t("o.none")}
        </Card>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div
            className={`overflow-hidden rounded-2xl border border-stone-200 bg-white md:block md:max-h-[70vh] md:overflow-y-auto ${selected ? "hidden" : ""}`}
          >
            {visible.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelected(item.id)}
                aria-pressed={item.id === o.id}
                className={`block w-full space-y-2 border-b border-stone-100 p-4 text-left text-sm last:border-none hover:bg-stone-50 ${item.id === o.id ? "md:bg-emerald-50 md:shadow-[inset_3px_0_#065f46]" : ""}`}
              >
                <span className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs text-stone-500">
                    №{item.number} · {date(item.created_at)}
                  </span>
                  <Badge tone={tone[item.status]}>{label(item.status)}</Badge>
                </span>
                <span className="flex flex-wrap justify-between gap-2 font-semibold">
                  <span className="truncate">{item.customer_name}</span>
                  {money(item.total, shop.currency)}
                </span>
                <span className="block truncate text-xs text-stone-500">
                  {item.order_items.map((i) => i.product_name).join(", ")}
                </span>
              </button>
            ))}
          </div>
          <div className={selected ? "" : "hidden md:block"}>
            <Button
              variant="ghost"
              className="mb-2 md:hidden!"
              onClick={() => setSelected("")}
            >
              <ArrowLeft size={16} />
              {t("nav.orders")}
            </Button>
            <Card className="space-y-5 p-4 break-words sm:p-6">
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-stone-500">
                    №{o.number} · {t(`o.channel.${o.channel}`)}
                  </span>
                  <Badge tone={tone[o.status]}>{label(o.status)}</Badge>
                </div>
                <h2 className="text-xl font-semibold">{o.customer_name}</h2>
                <div className="mt-3 flex flex-wrap gap-2 text-sm font-medium text-emerald-900">
                  <a
                    href={`tel:${o.phone}`}
                    className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2"
                  >
                    <Phone size={15} />
                    {o.phone}
                  </a>
                  {digits.length >= 9 && (
                    <a
                      href={`https://wa.me/${digits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2"
                    >
                      <MessageCircle size={16} />
                      WhatsApp
                    </a>
                  )}
                </div>
                {o.comment && (
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm whitespace-pre-wrap text-amber-950">
                    {o.comment}
                  </p>
                )}
              </div>
              <ul className="divide-y divide-stone-100 border-y border-stone-100 text-sm">
                {o.order_items.map((i) => {
                  const row = i.product_id ? stock[i.product_id] : undefined;
                  const free = i.size
                    ? row?.variants?.[i.size]
                    : row?.available;
                  return (
                    <li key={i.id} className="flex justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {Number(i.discount) === 1 && "🎁 "}
                          {i.product_name} {i.size} × {i.qty}
                        </p>
                        {Number(i.discount) > 0 && (
                          <span className="block text-xs text-emerald-800">
                            {Number(i.discount) === 1
                              ? ky ? "Белек" : "Подарок"
                              : `${ky ? "Арзандатуу" : "Скидка"} ${Math.round(Number(i.discount) * 10000) / 100}%`}
                          </span>
                        )}
                        {active(o) && (
                          <span
                            className={`text-xs ${row && free !== undefined && free >= 0 ? "text-emerald-800" : "text-amber-800"}`}
                          >
                            {row
                              ? `${ky ? "Резервде" : "В резерве"} ${i.qty} · ${ky ? "Бош" : "Свободно"} ${free ?? "—"}`
                              : t("err.product_unavailable")}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 tabular-nums">
                        {Number(i.discount) > 0 && (
                          <s className="mr-1 text-xs text-stone-400">
                            {money(i.qty * i.unit_price, shop.currency)}
                          </s>
                        )}
                        {money(
                          Math.round(i.qty * i.unit_price * (1 - Number(i.discount ?? 0)) * 100) / 100,
                          shop.currency,
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="flex justify-between font-semibold">
                <span>{t("o.total")}</span>
                {money(o.total, shop.currency)}
              </div>
              <div className="flex flex-wrap gap-2">
                {o.status === "new" && (
                  <Button disabled={busy} onClick={() => act(o, "confirmed")}>
                    {t("o.confirm")}
                  </Button>
                )}
                {o.status === "confirmed" && (
                  <Button disabled={busy} onClick={() => act(o, "ready")}>
                    {ky ? "Даяр деп белгилөө" : "Отметить готовым"}
                  </Button>
                )}
                {o.status === "ready" && (
                  <Button disabled={busy} onClick={() => act(o, "delivery")}>
                    {ky ? "Жеткирүүгө берүү" : "Передать в доставку"}
                  </Button>
                )}
                {active(o) && (
                  <>
                    <Button
                      variant={
                        o.status === "delivery" ? "primary" : "secondary"
                      }
                      disabled={busy}
                      onClick={() => act(o, "completed")}
                    >
                      {t("o.complete")}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => act(o, "cancelled")}
                    >
                      {t("o.cancel")}
                    </Button>
                  </>
                )}
                {o.status === "completed" && (
                  <span className="text-sm text-emerald-800">
                    ✓ {t("o.completed_note")}
                  </span>
                )}
                {isOwner && o.status === "cancelled" && (
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => act(o, "delete")}
                  >
                    {t("a.delete")}
                  </Button>
                )}
              </div>
              <div className="rounded-xl bg-stone-50 p-4">
                <h3 className="mb-3 text-sm font-semibold">
                  {ky ? "Буйрутманын тарыхы" : "История заказа"}
                </h3>
                <ol className="space-y-3 text-xs">
                  {stages
                    .filter((stage) => timeline[stage] || o.status === stage)
                    .map((stage) => (
                      <li key={stage} className="flex items-center gap-2">
                        <Check
                          size={16}
                          className="rounded-full bg-emerald-100 p-0.5 text-emerald-900"
                        />
                        <span className="flex-1 font-medium">
                          {label(stage)}
                        </span>
                        <span className="text-stone-500">
                          {timeline[stage] && date(timeline[stage])}
                        </span>
                      </li>
                    ))}
                </ol>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
