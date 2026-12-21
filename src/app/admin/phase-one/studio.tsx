"use client";
import { useEffect, useState } from "react";
import {
  Store,
  ReceiptText,
  Package,
  Tags,
  Layers,
  Contact,
  ChartColumn,
  RotateCcw,
  LockKeyhole,
  ShoppingBag,
  Minus,
  Plus,
} from "lucide-react";
import { LangSwitch, useT } from "@/lib/i18n";
import { Button, Card, Field, Input, Modal, Spinner } from "@/components/ui";
import { money, num } from "@/lib/format";
import type { State, Line, Channel, Quote, Ticket } from "./model";
import { quote, active, applies } from "./pricing";
import Promotions from "./promotions";
import Collections from "./collections";
import Profile from "./profile";
import Inventory from "./inventory";
import Storefront from "./storefront";

const endpoint = "/admin/phase-one/state";
const empty = { online: [] as Line[], pos: [] as Line[] };
type Snapshot = { revision: string; data: State; now: string };
function advance(now: string) {
  return new Date(Date.parse(now + ":00Z") + 60000).toISOString().slice(0, 16);
}

export default function Studio() {
  const { lang } = useT();
  const ky = lang === "ky";
  const tr = (ru: string, kg: string) => (ky ? kg : ru);
  const [snapshot, set] = useState<Snapshot>();
  const [tab, go] = useState(0);
  const [carts, change] = useState(empty);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [open, show] = useState(false);
  const [customer, name] = useState("");
  const [receipt, done] = useState<Ticket>();
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        set(await r.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) fail("load");
      });
    const interval = setInterval(
      () => set((old) => old && { ...old, now: advance(old.now) }),
      60000,
    );
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, []);
  const messages: Record<string, string> = {
    load: tr(
      "Не удалось открыть тестовый магазин. Обновите страницу.",
      "Сыноо дүкөнү ачылган жок. Баракты жаңылаңыз.",
    ),
    stock: tr(
      "Проверьте наличие и количество товара.",
      "Товардын санын текшериңиз.",
    ),
    reserved: tr(
      "Сначала закройте заказы с этим вариантом.",
      "Адегенде бул варианттын буйрутмаларын жабыңыз.",
    ),
    changed: tr(
      "Данные изменились. Проверьте сумму и повторите.",
      "Маалымат өзгөрдү. Сумманы текшерип, кайталаңыз.",
    ),
    complex: tr(
      "Разделите большую корзину на несколько чеков.",
      "Себетти бир нече чекке бөлүңүз.",
    ),
    invalid: tr(
      "Не удалось сохранить. Проверьте данные.",
      "Сакталган жок. Маалыматты текшериңиз.",
    ),
  };
  if (!snapshot)
    return error ? <p className="p-8">{messages.load}</p> : <Spinner />;
  const { data, revision, now } = snapshot;
  const channel: Channel = tab === 0 ? "online" : "pos";
  const cart = carts[channel];
  const setCart = (lines: Line[]) => {
    change((old) => ({ ...old, [channel]: lines }));
    fail("");
  };
  let result: Quote | undefined;
  let problem = "";
  try {
    if (tab < 2) result = quote(data, cart, channel, now);
  } catch (e) {
    problem = messages[(e as Error).message] || messages.invalid;
  }
  const run = async (action: string, args: object = {}) => {
    if (busy) return false;
    wait(true);
    fail("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Archa-Preview": "1" },
        body: JSON.stringify({ revision, action, ...args }),
      });
      const body = await response.json();
      if (body.data) set(body);
      else if (body.now) set((old) => old && { ...old, now: body.now });
      if (!response.ok) {
        fail(body.error ?? "invalid");
        return false;
      }
      if (action === "checkout") {
        done(body.data.tickets[0]);
        setCart([]);
        name("");
        show(false);
      }
      if (action === "reset") {
        change(empty);
        go(0);
        name("");
      }
      return true;
    } catch {
      fail("load");
      return false;
    } finally {
      wait(false);
    }
  };
  const props = {
    data,
    ky,
    busy,
    save: (patch: Partial<Omit<State, "tickets">>) => run("save", { patch }),
  };
  const checkout = (customer: string) =>
    run("checkout", {
      customer,
      cart,
      channel,
      expected: JSON.stringify(result),
    });
  const tabs = [
    [tr("Витрина", "Витрина"), Store],
    ["Касса", ReceiptText],
    [tr("Акции", "Акциялар"), Tags],
    [tr("Коллекции", "Жыйнактар"), Layers],
    [tr("Товары", "Товарлар"), Package],
    [tr("Профиль", "Профиль"), Contact],
    [tr("Заказы и отчёты", "Буйрутмалар жана отчет"), ChartColumn],
  ] as const;
  const pending = data.tickets.filter((t) => t.status === "pending").length;
  const cartLabel = tr("Корзина", "Себет");
  const changeLine = (id: string, patch: Partial<Line>) =>
    setCart(
      cart
        .map((l) => (l.variant === id ? { ...l, ...patch } : l))
        .filter((l) => l.qty > 0),
    );
  const hint = data.promos.flatMap((p) => {
    if (
      !active(p, data, channel, now) ||
      !["bundle", "second", "minimum"].includes(p.kind)
    )
      return [];
    let qty = 0,
      sum = 0;
    for (const l of cart) {
      const item = data.products.find((i) =>
        i.variants.some((v) => v.id === l.variant),
      );
      if (!l.manual && item && applies(p, item, data)) {
        qty += l.qty;
        sum += l.qty * item.price;
      }
    }
    const n = p.kind === "second" ? 2 : p.buy + p.free;
    const extra =
      p.kind === "minimum" ? money(p.minimum - sum) : num(n - (qty % n));
    if (!qty || (p.kind === "minimum" ? sum >= p.minimum : qty % n === 0))
      return [];
    return [p.name + " · " + tr("добавьте ещё ", "дагы кошуңуз ") + extra];
  });
  return (
    <div className="min-h-dvh pb-32 text-stone-900 wrap-anywhere">
      <header className="bg-emerald-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-1 px-3 py-3 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              Archa{" "}
              <span className="rounded-full bg-lime-100 px-2.5 py-1 text-[11px] tracking-wide text-emerald-950">
                LAB 01
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1 text-xs text-emerald-100">
              <LockKeyhole size={12} />
              {tr("Тестовый магазин", "Сыноо дүкөнү")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={busy}
              aria-label={tr(
                "Сбросить тест",
                "Сыноону баштапкы абалга кайтаруу",
              )}
              title={tr("Сбросить тест", "Кайра баштоо")}
              className="p-2"
              onClick={() => {
                if (
                  confirm(
                    tr(
                      "Заменить все тестовые данные исходными примерами?",
                      "Сыноо маалыматтары баштапкы абалга келтирилсинби?",
                    ),
                  )
                )
                  void run("reset");
              }}
            >
              <RotateCcw size={17} />
            </button>
            <LangSwitch />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 sm:px-6">
        <nav className="my-3 grid grid-cols-4 sm:flex sm:flex-wrap gap-1 rounded-2xl border border-stone-200 bg-white p-1 text-xs font-medium shadow-xs sm:text-sm">
          {tabs.map(([label, Icon], i) => (
            <button
              key={i}
              aria-pressed={tab === i}
              className={`flex min-h-11 grow items-center justify-center gap-1 rounded-xl px-0.5 sm:px-2 text-stone-600 hover:bg-stone-100 aria-pressed:bg-emerald-900 aria-pressed:text-white ${i === 6 ? "col-span-2" : ""}`}
              onClick={() => {
                go(i);
                fail("");
                show(false);
              }}
            >
              <Icon className="hidden sm:inline" size={16} />
              {label}
              {i === 6 && !!pending && (
                <span className="rounded-full bg-amber-100 px-2 text-amber-900">
                  {pending}
                </span>
              )}
            </button>
          ))}
        </nav>
        {error && !open && (
          <p
            role="alert"
            className="mb-3 rounded-xl bg-red-50 p-3 text-red-700"
          >
            {messages[error] ?? messages.invalid}
          </p>
        )}
        {tab < 2 && (
          <Storefront
            key={channel}
            {...props}
            {...{ channel, cart, setCart, checkout, now }}
          />
        )}
        {tab === 2 && <Promotions {...props} />}
        {tab === 3 && <Collections {...props} />}
        {tab === 4 && <Inventory {...props} />}
        {tab === 5 && <Profile {...props} />}
        {tab === 6 && <History data={data} ky={ky} busy={busy} run={run} />}
      </main>
      {tab < 2 && cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-linear-to-t from-stone-50 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            className="mx-auto flex min-h-14 w-full max-w-lg items-center justify-between gap-2 rounded-2xl bg-emerald-900 px-5 text-sm font-semibold text-white shadow-xl"
            onClick={() => show(true)}
          >
            <span className="flex items-center gap-2">
              <ShoppingBag size={19} />
              {cartLabel} · {cart.reduce((a, b) => a + b.qty, 0)}
            </span>
            {result ? money(result.total) : tr("Проверить", "Текшерүү")} →
          </button>
        </div>
      )}
      <Modal open={open} title={cartLabel} onClose={() => show(false)}>
        <div className="space-y-4 text-sm">
          {cart.map((l) => {
            const item = data.products.find((p) =>
              p.variants.some((v) => v.id === l.variant),
            );
            const v = item?.variants.find((v) => v.id === l.variant);
            return (
              <div
                key={l.variant}
                className="space-y-2 border-b border-stone-100 pb-3"
              >
                <b>
                  {[item?.name, v?.color, v?.size]
                    .filter(Boolean)
                    .join(" · ") || messages.stock}
                </b>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Button
                      variant="secondary"
                      aria-label="−"
                      onClick={() => {
                        changeLine(l.variant, { qty: l.qty - 1 });
                        if (cart.length === 1 && l.qty === 1) show(false);
                      }}
                    >
                      <Minus size={15} />
                    </Button>
                    {l.qty}
                    <Button
                      variant="secondary"
                      aria-label="+"
                      disabled={l.qty >= (v?.stock ?? 0)}
                      onClick={() => changeLine(l.variant, { qty: l.qty + 1 })}
                    >
                      <Plus size={15} />
                    </Button>
                  </div>
                  {money((item?.price ?? 0) * l.qty)}
                </div>
                {tab === 1 && (
                  <>
                    <label className="flex items-center justify-between gap-2">
                      {tr("Ручная скидка, %", "Кол менен арзандатуу, %")}
                      <Input
                        className="max-w-24"
                        type="number"
                        min="0"
                        max="100"
                        placeholder="0"
                        value={l.manual || ""}
                        onChange={(e) =>
                          changeLine(l.variant, {
                            manual: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    {!!l.manual && (
                      <p className="text-xs text-amber-800">
                        {tr(
                          "Заменяет акции для этой позиции",
                          "Бул товар үчүн акцияны алмаштырат",
                        )}
                      </p>
                    )}
                  </>
                )}
              </div>
            );
          })}
          {hint.map((h, i) => (
            <p key={i} className="text-xs text-emerald-800">
              {h}
            </p>
          ))}
          {result && <Summary value={result} ky={ky} />}
          {tab === 0 && (
            <Field
              label={tr("Имя для тестового заказа", "Сыноо буйрутмасынын аты")}
            >
              <Input
                value={customer}
                placeholder="Demo"
                onChange={(e) => name(e.target.value)}
              />
            </Field>
          )}
          {(problem || error) && (
            <p role="alert" className="text-red-700">
              {problem || messages[error]}
            </p>
          )}
          <Button
            disabled={busy || !cart.length || !result}
            className="w-full"
            onClick={() => checkout(customer)}
          >
            {tab === 0
              ? tr("Оформить заказ", "Буйрутма берүү")
              : tr("Провести продажу", "Сатуу")}
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!receipt}
        title={
          receipt?.channel === "pos"
            ? tr("Продажа записана", "Сатуу катталды")
            : tr("Заказ в резерве", "Буйрутма сакталды")
        }
        onClose={() => done(undefined)}
      >
        {receipt && <Summary value={receipt} ky={ky} />}
        <Button
          className="mt-5 w-full"
          onClick={() => {
            done(undefined);
            go(6);
          }}
        >
          {tabs[6][0]} →
        </Button>
      </Modal>
    </div>
  );
}

function Summary({ value, ky }: { value: Quote; ky: boolean }) {
  return (
    <div className="space-y-2 rounded-xl bg-stone-50 p-3 text-sm tabular-nums">
      {value.lines.map((l, i) => (
        <div key={i}>
          <div className="flex flex-wrap justify-between gap-1">
            <span>
              {l.qty} × {l.name}
            </span>
            <b>{money(l.qty * l.price - l.discount)}</b>
          </div>
          {(l.promoName || l.manual !== undefined) && (
            <div className="text-xs text-emerald-800">
              {l.gift && (ky ? "Белек · " : "Подарок · ")}
              {l.promoName ?? (ky ? "Кол менен" : "Вручную")}{" "}
              {l.discount > 0 && "−" + money(l.discount)}
            </div>
          )}
        </div>
      ))}
      <p className="flex justify-between gap-2 border-t border-stone-200 pt-2 text-emerald-800">
        {ky ? "Үнөм" : "Экономия"} <b>{money(value.savings)}</b>
      </p>
      <p className="flex justify-between gap-2 text-base font-semibold">
        {ky ? "Жалпы" : "Итого"} <span>{money(value.total)}</span>
      </p>
    </div>
  );
}

function History({
  data,
  ky,
  busy,
  run,
}: {
  data: State;
  ky: boolean;
  busy: boolean;
  run: (action: string, args: object) => Promise<boolean>;
}) {
  const completed = data.tickets.filter((t) => t.status === "completed");
  const tr = (ru: string, kg: string) => (ky ? kg : ru);
  const reports = new Map<
    string,
    {
      count: Set<string>;
      discount: number;
      cost: number;
      gift: number;
      revenue: number;
    }
  >();
  for (const ticket of completed)
    for (const l of ticket.lines) {
      if (!l.promo) continue;
      const key = l.promoName + " · " + l.promo;
      const stats = reports.get(key) ?? {
        count: new Set<string>(),
        discount: 0,
        cost: 0,
        gift: 0,
        revenue: 0,
      };
      stats.count.add(ticket.id);
      stats.discount += l.discount;
      stats.cost += l.qty * l.cost;
      stats.revenue += l.qty * l.price - l.discount;
      if (l.gift) stats.gift += l.cost * l.qty;
      reports.set(key, stats);
    }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {(["total", "savings", "profit"] as const).map((k, i) => (
          <Card key={k} className="p-4">
            <p className="text-sm text-stone-500">
              {
                [
                  tr("Выручка", "Киреше"),
                  tr("Скидки", "Арзандатуу"),
                  tr("Прибыль", "Пайда"),
                ][i]
              }
            </p>
            <strong className="text-xl">
              {money(completed.reduce((sum, t) => sum + t[k], 0))}
            </strong>
          </Card>
        ))}
      </div>
      <h2 className="text-lg font-semibold">
        {tr("Акции · завершённые продажи", "Акциялар · аяктаган сатуулар")}
      </h2>
      {!reports.size && (
        <p className="text-sm text-stone-500">
          {tr(
            "Завершите продажу с акцией, чтобы увидеть результат.",
            "Натыйжаны көрүү үчүн акция менен сатууну аяктаңыз.",
          )}
        </p>
      )}
      {[...reports].map(([key, r]) => (
        <Card key={key} className="p-4">
          <b>{key.slice(0, key.lastIndexOf(" · "))}</b> · {r.count.size}{" "}
          {tr("чек.", "чек")}
          <p className="mt-1 text-sm">
            {tr("Скидки", "Арзандатуу")} {money(r.discount)} ·{" "}
            {tr("Себестоимость подарков", "Белектердин наркы")} {money(r.gift)}{" "}
            · {tr("Выручка", "Киреше")} {money(r.revenue)} ·{" "}
            {tr("Прибыль", "Пайда")} {money(r.revenue - r.cost)}
          </p>
        </Card>
      ))}
      <h2 className="text-lg font-semibold">
        {tr("Заказы и чеки", "Буйрутмалар жана чектер")}
      </h2>
      {!data.tickets.length && (
        <p>
          {tr(
            "Оформите заказ с витрины или продажу в кассе.",
            "Витринадан буйрутма бериңиз же кассадан сатыңыз.",
          )}
        </p>
      )}
      {data.tickets.map((t) => (
        <Card key={t.id} className="space-y-3 p-4">
          <div className="flex flex-wrap justify-between gap-1 text-sm">
            <b>
              {t.channel === "pos" ? "Касса" : "Онлайн"} ·{" "}
              {t.date.replace("T", " ")} {t.customer}
            </b>
            {t.status === "completed"
              ? tr("Завершён", "Аяктады")
              : t.status === "cancelled"
                ? tr("Отменён", "Жокко чыгарылды")
                : tr("В резерве", "Сакталды")}
          </div>
          <Summary value={t} ky={ky} />
          {t.status === "pending" && (
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy}
                onClick={() => run("complete", { id: t.id })}
              >
                {tr("Завершить продажу", "Сатууну аяктоо")}
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => run("cancel", { id: t.id })}
              >
                {tr("Отменить заказ", "Буйрутманы жокко чыгаруу")}
              </Button>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
