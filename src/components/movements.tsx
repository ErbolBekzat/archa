"use client";

import {
  useCallback,
  useSyncExternalStore,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useSearchParams } from "next/navigation";
import { HistoryFilters, MobileHistory } from "./mobile-history";
import { Register, paymentLabel } from "./register";
import { Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { errKey, fmtDate, money, num, today } from "@/lib/format";
import type { Product, Sale } from "@/lib/types";
import { useShop } from "./shop-context";
import {
  Button,
  Card,
  ErrorText,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
} from "./ui";

type Kind = "purchases" | "sales";
type Row = Sale; // purchases simply lack discount/revenue/profit

function nextMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}

export function ProductSelect({
  products,
  value,
  onChange,
  required,
}: {
  products: Product[];
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  const { t } = useT();
  const groups = useMemo(() => {
    const g = new Map<string, Product[]>();
    for (const p of products) {
      if (p.is_archived && p.id !== value) continue;
      const k = p.category ?? "";
      g.set(k, [...(g.get(k) ?? []), p]);
    }
    return [...g.entries()].sort(([a], [b]) =>
      a === "" ? 1 : b === "" ? -1 : a.localeCompare(b),
    );
  }, [products, value]);
  return (
    <Select
      required={required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{t("m.choose_product")}</option>
      {groups.map(([cat, ps]) =>
        cat ? (
          <optgroup key={cat} label={cat}>
            {ps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        ) : (
          ps.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))
        ),
      )}
    </Select>
  );
}

// Keep only one copy of potentially thousands of history rows in the DOM.
const desktopQuery = "(min-width: 64rem)";
function subscribeLayout(listener: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export function Movements({ kind }: { kind: Kind }) {
  const { t, lang } = useT();
  const desktop = useSyncExternalStore(
    subscribeLayout,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  );
  const params = useSearchParams();
  const { shop, isOwner, products, refresh } = useShop();
  const isSale = kind === "sales";
  const [months, setMonths] = useState<string[]>([]);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [productFilter, setProductFilter] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const adding = params.get("new") === "1";
  function toggleRegister(open: boolean) {
    const url = new URL(location.href);
    if (open) url.searchParams.set("new", "1");
    else {
      url.searchParams.delete("new");
      url.searchParams.delete("product");
    }
    window.history.replaceState(null, "", url);
  }
  const [editing, setEditing] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const byId = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products],
  );
  const cur = shop.currency;

  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    setRows(null);
    const out: Row[] = [];
    for (let from = 0; ; from += 1000) {
      let q = supabase
        .from(kind)
        .select("*")
        .eq("shop_id", shop.id)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, from + 999);
      if (month)
        q = q.gte("date", `${month}-01`).lt("date", `${nextMonth(month)}-01`);
      if (productFilter) q = q.eq("product_id", productFilter);
      const { data } = await q;
      if (id !== request.current) return;
      out.push(...((data as Row[]) ?? []));
      if (!data || data.length < 1000) break;
    }
    setRows(out);
  }, [kind, shop.id, month, productFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    supabase
      .from("monthly_summary")
      .select("month")
      .eq("shop_id", shop.id)
      .order("month", { ascending: false })
      .then(({ data }) => {
        const ms = (data ?? []).map((r: { month: string }) =>
          r.month.slice(0, 7),
        );
        const now = today().slice(0, 7);
        setMonths(ms.includes(now) ? ms : [now, ...ms]);
      });
  }, [shop.id, rows]);

  const totals = useMemo(() => {
    const r = rows ?? [];
    return {
      qty: r.reduce((a, x) => a + x.qty, 0),
      cost: r.reduce((a, x) => a + x.qty * Number(x.unit_cost), 0),
      revenue: r.reduce((a, x) => a + Number(x.revenue ?? 0), 0),
      profit: r.reduce((a, x) => a + Number(x.profit ?? 0), 0),
    };
  }, [rows]);

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    const { error } = await supabase
      .from(kind)
      .update({
        date: editing.date,
        qty: Math.round(Number(editing.qty)),
        unit_cost: Number(editing.unit_cost),
        unit_price: Number(editing.unit_price),
        ...(isSale ? { discount: Number(editing.discount) } : {}),
      })
      .eq("id", editing.id);
    setBusy(false);
    if (error) {
      setError(t(errKey(error)));
      return;
    }
    setEditing(null);
    load();
    refresh();
  }

  async function del(id: string) {
    if (!confirm(t("a.confirm_delete"))) return false;
    const { error } = await supabase.from(kind).delete().eq("id", id);
    if (error) {
      alert(t(errKey(error)));
      return false;
    }
    setEditing(null);
    load();
    refresh();
    return true;
  }

  return (
    <div>
      <PageHeader
        title={t(isSale ? "nav.sales" : "nav.purchases")}
        actions={
          <Button onClick={() => toggleRegister(true)}>
            <Plus className="h-4 w-4" />
            <span className="hidden lg:inline">
              {t(isSale ? "m.add_sale" : "m.add_purchase")}
            </span>
            <span className="lg:hidden">{t("a.add")}</span>
          </Button>
        }
      />

      <HistoryFilters
        month={month}
        months={months}
        setMonth={setMonth}
        products={products}
        product={productFilter}
        setProduct={setProductFilter}
      />
      <div className="mb-4 hidden lg:flex flex-wrap gap-2">
        <Select
          className="max-w-[10rem]"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        >
          <option value="">
            {t("m.month")}: {t("a.all")}
          </option>
          {months.map((m) => (
            <option key={m} value={m}>
              {m.slice(5)}.{m.slice(0, 4)}
            </option>
          ))}
        </Select>
        <div className="w-full max-w-xs">
          <ProductSelect
            products={products}
            value={productFilter}
            onChange={setProductFilter}
          />
        </div>
      </div>

      <div className="mb-3 hidden flex-wrap gap-x-6 gap-y-1 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 lg:flex">
        <span>{t("m.count", { n: rows?.length ?? 0 })}</span>
        <span>
          {t("m.qty")}: <b>{num(totals.qty)}</b>
        </span>
        {isSale ? (
          <>
            <span>
              {t("m.revenue")}: <b>{money(totals.revenue, cur)}</b>
            </span>
            <span>
              {t("m.profit")}:{" "}
              <b className="text-emerald-800">{money(totals.profit, cur)}</b>
            </span>
          </>
        ) : (
          <span>
            {t("m.total_cost")}: <b>{money(totals.cost, cur)}</b>
          </span>
        )}
      </div>

      {rows === null ? (
        <Spinner />
      ) : !desktop ? (
        <MobileHistory
          rows={rows}
          sale={isSale}
          cur={cur}
          totals={totals}
          byId={byId}
          edit={
            isOwner
              ? (row) => {
                  setError("");
                  setEditing(row);
                }
              : undefined
          }
          remove={isOwner ? del : undefined}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("m.date")}</th>
                <th>{t("m.product")}</th>
                <th className="num">{t("m.qty")}</th>
                {isSale ? (
                  <>
                    <th className="num">{t("m.unit_price")}</th>
                    <th className="num">{t("m.discount")}</th>
                    <th className="num">{t("m.revenue")}</th>
                    <th className="num">{t("m.profit")}</th>
                  </>
                ) : (
                  <>
                    <th className="num">{t("m.unit_cost")}</th>
                    <th className="num">{t("m.total_cost")}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={() =>
                    isOwner && (setError(""), setEditing({ ...r }))
                  }
                  className={isOwner ? "cursor-pointer hover:bg-stone-50" : ""}
                >
                  <td className="whitespace-nowrap text-stone-500">
                    {fmtDate(r.date)}
                  </td>
                  <td>
                    {byId[r.product_id]?.name ?? "—"} {r.size}
                    {r.payment && (
                      <div className="text-xs text-stone-500">
                        {paymentLabel(r.payment, lang)}
                      </div>
                    )}
                    {r.note && (
                      <div className="text-xs text-stone-400">{r.note}</div>
                    )}
                  </td>
                  <td className="num">{r.qty}</td>
                  {isSale ? (
                    <>
                      <td className="num">{money(r.unit_price, "")}</td>
                      <td className="num">
                        {Number(r.discount)
                          ? `${num(Number(r.discount) * 100)}%`
                          : ""}
                      </td>
                      <td className="num">{money(r.revenue, "")}</td>
                      <td
                        className={`num ${Number(r.profit) < 0 ? "text-red-700" : "text-emerald-800"}`}
                      >
                        {money(r.profit, "")}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="num">{money(r.unit_cost, "")}</td>
                      <td className="num">
                        {money(r.qty * Number(r.unit_cost), "")}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {adding && (
        <Register
          initialId={params.get("product")}
          kind={kind}
          close={() => toggleRegister(false)}
          changed={(date) => {
            if (month && date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
            else load();
            refresh();
          }}
        />
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? (byId[editing.product_id]?.name ?? "") : ""}
      >
        {editing && (
          <form onSubmit={saveEdit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("m.date")}>
                <Input
                  type="date"
                  required
                  value={editing.date}
                  onChange={(e) =>
                    setEditing({ ...editing, date: e.target.value })
                  }
                />
              </Field>
              <Field label={t("m.qty")}>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={editing.qty}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      qty: e.target.value as unknown as number,
                    })
                  }
                />
              </Field>
              <Field label={t("m.unit_cost")}>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={editing.unit_cost}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      unit_cost: e.target.value as unknown as number,
                    })
                  }
                />
              </Field>
              <Field label={t("m.unit_price")}>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={editing.unit_price}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      unit_price: e.target.value as unknown as number,
                    })
                  }
                />
              </Field>
              {isSale && (
                <Field label={t("m.discount")}>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={Math.round(Number(editing.discount) * 10000) / 100}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        discount: (Number(e.target.value) || 0) / 100,
                      })
                    }
                  />
                </Field>
              )}
            </div>
            <ErrorText>{error}</ErrorText>
            <div className="flex justify-between gap-2">
              <Button variant="danger" onClick={() => del(editing.id)}>
                {t("a.delete")}
              </Button>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setEditing(null)}>
                  {t("a.cancel")}
                </Button>
                <Button type="submit" disabled={busy}>
                  {t("a.save")}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
