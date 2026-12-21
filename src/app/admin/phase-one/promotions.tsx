"use client";

import { useEffect, useState } from "react";
import {
  CalendarDays,
  Gift,
  Percent,
  Plus,
  Tags,
  Pencil,
  Pause,
  Play,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  Textarea,
  ErrorText,
} from "@/components/ui";
import { uses } from "./pricing";
import type { Promo, Props, Ticket } from "./model";

function bishkek(offsetDays = 0) {
  return new Date(Date.now() + (6 + 24 * offsetDays) * 3600000)
    .toISOString()
    .slice(0, 16);
}

function createPromo(): Promo {
  return {
    id: crypto.randomUUID(),
    name: "",
    description: "",
    image: "",
    fullscreen: false,
    enabled: true,
    start: bishkek(),
    end: bishkek(7),
    channel: "both",
    kind: "percent",
    value: 10,
    buy: 2,
    free: 1,
    minimum: 1000,
    gift: "",
    scope: "all",
    targets: [],
    limit: 0,
  };
}

function results(tickets: Ticket[], id: string) {
  let count = 0,
    units = 0,
    discount = 0,
    revenue = 0,
    cost = 0,
    giftCost = 0;
  for (const ticket of tickets) {
    if (ticket.status !== "completed") continue;
    const lines = ticket.lines.filter((line) => line.promo === id);
    if (!lines.length) continue;
    count++;
    for (const line of lines) {
      units += line.qty;
      discount += line.discount;
      revenue += line.price * line.qty - line.discount;
      cost += line.cost * line.qty;
      if (line.gift) giftCost += line.cost * line.qty;
    }
  }
  return { count, units, discount, revenue, giftCost, profit: revenue - cost };
}

const money = (value: number) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " сом";
const dateLabel = (date: string) =>
  date.slice(0, 10).split("-").reverse().join(".") + " " + date.slice(11);

export default function Promotions({ data, save, ky, busy }: Props) {
  const t = (ru: string, kg: string) => (ky ? kg : ru);
  const [now, setNow] = useState(bishkek);
  useEffect(() => {
    const timer = setInterval(() => setNow(bishkek()), 15000);
    return () => clearInterval(timer);
  }, []);
  const [draft, setDraft] = useState<Promo | null>(null);
  const [remove, setRemove] = useState<Promo | null>(null);
  const [error, setError] = useState("");
  const { products, collections, promos, tickets } = data;
  const kinds = {
    percent: t("Процентная скидка", "Пайыздык арзандатуу"),
    fixed: t("Скидка в сомах", "Сом менен арзандатуу"),
    bundle: t("Купи X, получи Y бесплатно", "X сатып алсаңыз, Y акысыз"),
    second: t("Скидка на второй товар", "Экинчи товарга арзандатуу"),
    gift: t("Подарок к покупке", "Сатып алууга белек"),
    minimum: t("Скидка от суммы чека", "Чектин суммасына жараша арзандатуу"),
  };
  const channels = {
    both: t("Онлайн и касса", "Онлайн жана касса"),
    online: "Онлайн",
    pos: "Касса",
  };
  const scopes = {
    all: t("Все товары", "Бардык товарлар"),
    products: t("Отдельные товары", "Айрым товарлар"),
    category: t("Категории", "Категориялар"),
    collection: t("Коллекции", "Коллекциялар"),
  };
  const variants = products.flatMap((item) =>
    item.variants.map((v) => ({
      id: v.id,
      label: [item.name, v.color, v.size].filter(Boolean).join(" · "),
      stock: v.stock,
      cost: item.cost,
    })),
  );
  const choices =
    draft?.scope === "category"
      ? Array.from(
          new Set(products.map((item) => item.category).filter(Boolean)),
          (name) => ({ name, id: name }),
        )
      : draft?.scope === "collection"
        ? collections
        : products;
  const targets =
    draft?.targets.filter((id) => choices.some((option) => option.id === id)) ??
    [];
  const selected = products.filter((item) => {
    switch (draft?.scope) {
      case "all":
        return true;
      case "products":
        return targets.includes(item.id);
      case "category":
        return targets.includes(item.category);
      case "collection":
        return collections.some(
          (c) => targets.includes(c.id) && c.products.includes(item.id),
        );
      default:
        return false;
    }
  });
  const gift = variants.find((v) => v.id === draft?.gift);
  const below = draft
    ? selected.filter((item) => {
        const discount =
          draft.kind === "fixed"
            ? draft.value
            : draft.kind === "bundle"
              ? (item.price * draft.free) / (draft.buy + draft.free)
              : draft.kind === "gift"
                ? (gift?.cost ?? 0)
                : (item.price * draft.value) / 100;
        return item.price - discount < item.cost;
      })
    : [];
  const editing = promos.some((p) => p.id === draft?.id);
  function change(patch: Partial<Promo>) {
    if (draft) setDraft({ ...draft, ...patch });
    setError("");
  }
  function close() {
    setDraft(null);
    setRemove(null);
    setError("");
  }
  async function persist(next: Promo[]) {
    setError("");
    if (await save({ promos: next })) close();
    else
      setError(
        t("Не удалось сохранить изменения.", "Өзгөртүүлөр сакталган жок."),
      );
  }
  function submit() {
    if (!draft) return;
    if (!draft.name.trim())
      return setError(t("Введите название.", "Аталышын жазыңыз."));
    if (draft.start && draft.end && draft.end <= draft.start)
      return setError(
        t(
          "Окончание должно быть позже начала.",
          "Аяктоо убактысы башталыштан кийин болушу керек.",
        ),
      );
    if (draft.scope !== "all" && !targets.length)
      return setError(
        t(
          "Выберите хотя бы один вариант охвата.",
          "Кеминде бир вариантты тандаңыз.",
        ),
      );
    if (draft.kind === "gift" && !gift)
      return setError(t("Выберите подарок.", "Белек тандаңыз."));
    const promo = {
      ...draft,
      name: draft.name.trim(),
      targets: draft.scope === "all" ? [] : targets,
      gift: draft.kind === "gift" ? draft.gift : "",
    };
    return persist(
      editing
        ? promos.map((p) => (p.id === promo.id ? promo : p))
        : [promo, ...promos],
    );
  }
  function numeric(
    key: "value" | "buy" | "free" | "minimum" | "limit",
    label: string,
    min = 1,
    max?: number,
  ) {
    if (!draft) return null;
    return (
      <Field label={label}>
        <Input
          type="number"
          required
          min={min}
          max={max}
          value={draft[key] || (min === 0 ? 0 : "")}
          onChange={(e) => change({ [key]: Number(e.target.value) })}
        />
      </Field>
    );
  }
  const cancel = t("Отмена", "Жокко чыгаруу");
  const add = t("Создать акцию", "Акция түзүү");
  const del = t("Удалить", "Өчүрүү");
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("Акции", "Акциялар")}</h2>
          <p className="mt-1 text-sm text-stone-500">
            {t(
              "Время Бишкека · Статистика по акционным позициям в завершённых чеках",
              "Бишкек убактысы · Аяктаган чектердеги акциялык товарлар боюнча статистика",
            )}
          </p>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            setError("");
            setDraft(createPromo());
          }}
        >
          <Plus size={17} />
          {add}
        </Button>
      </div>
      {!draft && !remove && <ErrorText>{error}</ErrorText>}
      {!promos.length && (
        <Card className="py-12 text-center">
          <Tags className="mx-auto mb-3 text-emerald-800" />
          {t("Пока нет акций", "Азырынча акциялар жок")}
        </Card>
      )}
      {promos.map((p) => {
        const stats = results(tickets, p.id);
        const stopped = !p.enabled,
          expired = !!p.end && p.end < now,
          planned = p.start > now,
          used = p.limit ? uses(p, data) : 0,
          spent = p.limit > 0 && used >= p.limit;
        const Icon =
          p.kind === "gift"
            ? Gift
            : p.kind === "fixed" || p.kind === "bundle"
              ? Tags
              : Percent;
        const summary =
          p.kind === "bundle"
            ? p.buy + " + " + p.free
            : p.kind === "gift"
              ? variants.find((v) => v.id === p.gift)?.label
              : p.kind === "fixed"
                ? money(p.value)
                : p.value +
                  "%" +
                  (p.kind === "minimum" ? " · ≥ " + money(p.minimum) : "");
        const metrics = [
          [t("Чеки", "Чектер"), stats.count],
          [t("Штук", "Даана"), stats.units],
          [t("Скидки", "Арзандатуулар"), money(stats.discount)],
          [t("Выручка", "Түшүм"), money(stats.revenue)],
          [t("Прибыль", "Пайда"), money(stats.profit)],
          [t("Стоимость подарков", "Белектердин наркы"), money(stats.giftCost)],
        ];
        return (
          <Card key={p.id} className="overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
              <div className="flex min-w-0 flex-1 basis-72 gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
                  <Icon size={21} />
                </span>
                <div className="min-w-0 break-words text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="max-w-full text-base font-semibold">
                      {p.name}
                    </h3>
                    <Badge
                      tone={
                        stopped || expired
                          ? "gray"
                          : spent
                            ? "amber"
                            : planned
                              ? "blue"
                              : "green"
                      }
                    >
                      {stopped
                        ? t("На паузе", "Токтотулду")
                        : expired
                          ? t("Завершена", "Аяктады")
                          : spent
                            ? t("Лимит исчерпан", "Чекке жетти")
                            : planned
                              ? t("Запланирована", "Пландалды")
                              : t("Активна", "Активдүү")}
                    </Badge>
                  </div>
                  <p className="mt-1 font-medium text-emerald-800">
                    {kinds[p.kind]} · {summary}
                  </p>
                  <p className="mt-1 text-stone-500">
                    {channels[p.channel]} · {scopes[p.scope]}{" "}
                    {p.scope !== "all" && "(" + p.targets.length + ")"}
                  </p>
                  <p className="mt-2 text-xs text-stone-500">
                    <CalendarDays
                      size={14}
                      className="mr-1 inline align-text-bottom"
                    />
                    {!p.start && !p.end
                      ? t("Без ограничений по времени", "Убакыт чектөөсүз")
                      : (p.start ? dateLabel(p.start) : "…") +
                        " — " +
                        (p.end ? dateLabel(p.end) : "…")}{" "}
                    {p.limit > 0 &&
                      " · " +
                        t("Лимит с заказами", "Буйрутмалар менен чек") +
                        " " +
                        used +
                        " / " +
                        p.limit}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button
                  variant="secondary"
                  className="!px-2.5"
                  disabled={busy}
                  onClick={() =>
                    persist(
                      promos.map((current) =>
                        current.id === p.id
                          ? { ...current, enabled: !p.enabled }
                          : current,
                      ),
                    )
                  }
                >
                  {p.enabled ? <Pause size={15} /> : <Play size={15} />}
                  {p.enabled
                    ? t("Пауза", "Токтотуу")
                    : t("Включить", "Иштетүү")}
                </Button>
                <Button
                  disabled={busy}
                  variant="ghost"
                  onClick={() => {
                    setError("");
                    setDraft(p);
                  }}
                >
                  <Pencil size={15} />
                  {t("Изменить", "Өзгөртүү")}
                </Button>
                <Button
                  disabled={busy}
                  className="!px-2"
                  variant="ghost"
                  title={del}
                  aria-label={del + " " + p.name}
                  onClick={() => {
                    setError("");
                    setRemove(p);
                  }}
                >
                  <Trash2 size={17} />
                </Button>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 border-t border-stone-100 bg-stone-50/70 p-4 sm:grid-cols-3 lg:grid-cols-6 sm:px-5">
              {metrics.map(([label, value], i) => (
                <div key={label}>
                  <dt className="text-xs text-stone-500">{label}</dt>
                  <dd
                    className={`mt-1 break-words text-sm font-semibold tabular-nums ${i === 4 ? (stats.profit < 0 ? "text-red-700" : "text-emerald-800") : ""}`}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        );
      })}
      <Modal
        open={!!remove}
        onClose={() => !busy && close()}
        title={t("Удалить акцию?", "Акция өчүрүлсүнбү?")}
      >
        <p className="break-words text-sm">{remove?.name}</p>
        <ErrorText>{error}</ErrorText>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={close}>
            {cancel}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => persist(promos.filter((p) => p.id !== remove?.id))}
          >
            {del}
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!draft}
        onClose={() => !busy && close()}
        title={editing ? t("Изменить акцию", "Акцияны өзгөртүү") : add}
        wide
      >
        {draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <fieldset
              disabled={busy}
              className="grid min-w-0 gap-4 text-sm sm:grid-cols-2"
            >
              <Field label={t("Название", "Аталышы")} className="sm:col-span-2">
                <Input
                  required
                  value={draft.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </Field>
              <Field label={t("Тип акции", "Акциянын түрү")}>
                <Select
                  value={draft.kind}
                  onChange={(e) =>
                    change({ kind: e.target.value as Promo["kind"], value: 10 })
                  }
                >
                  {Object.entries(kinds).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              {draft.kind === "bundle" ? (
                <div className="grid grid-cols-2 gap-2">
                  {numeric("buy", t("Купить, шт.", "Сатып алуу, даана"))}
                  {numeric("free", t("Бесплатно, шт.", "Акысыз, даана"))}
                </div>
              ) : draft.kind === "gift" ? (
                <Field label={t("Подарок · остаток", "Белек · калдыгы")}>
                  <Select
                    required
                    value={draft.gift}
                    onChange={(e) => change({ gift: e.target.value })}
                  >
                    <option value="">
                      {t("Выберите вариант", "Вариант тандаңыз")}
                    </option>
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} · {v.stock}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                numeric(
                  "value",
                  t("Скидка", "Арзандатуу") +
                    (draft.kind === "fixed" ? ", сом" : ", %"),
                  1,
                  draft.kind === "fixed" ? undefined : 100,
                )
              )}
              {draft.kind === "minimum" &&
                numeric(
                  "minimum",
                  t("Чек от, сом", "Чектин эң аз суммасы, сом"),
                )}
              {draft.kind === "bundle" && (
                <p className="text-xs text-stone-500 sm:col-span-2">
                  {t(
                    "Бесплатны самые дешёвые позиции в наборе.",
                    "Топтомдогу эң арзан товарлар акысыз.",
                  )}
                </p>
              )}
              {draft.kind === "gift" && gift && gift.stock < 1 && (
                <p className="text-amber-800 sm:col-span-2">
                  {t("Подарка нет в наличии.", "Белек кампада жок.")}
                </p>
              )}
              <Field label={t("Канал продаж", "Сатуу каналы")}>
                <Select
                  value={draft.channel}
                  onChange={(e) =>
                    change({ channel: e.target.value as Promo["channel"] })
                  }
                >
                  {Object.entries(channels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label={t(
                  "На что действует акция",
                  "Акция кайсы товарларга тиешелүү",
                )}
              >
                <Select
                  value={draft.scope}
                  onChange={(e) =>
                    change({
                      scope: e.target.value as Promo["scope"],
                      targets: [],
                    })
                  }
                >
                  {Object.entries(scopes).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              {draft.scope !== "all" && (
                <div className="max-h-44 overflow-auto rounded-xl border border-stone-200 p-3 sm:col-span-2">
                  {!choices.length &&
                    t("Нет доступных вариантов", "Варианттар жок")}
                  {choices.map(({ id, name }) => (
                    <label key={id} className="flex items-center gap-2 py-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-emerald-800"
                        checked={targets.includes(id)}
                        onChange={(e) =>
                          change({
                            targets: e.target.checked
                              ? [...targets, id]
                              : targets.filter((item) => item !== id),
                          })
                        }
                      />
                      {name}
                    </label>
                  ))}
                </div>
              )}
              {below.length > 0 && (
                <div
                  role="status"
                  className="rounded-xl bg-amber-50 p-3 text-amber-900 sm:col-span-2"
                >
                  <TriangleAlert size={16} className="mr-2 inline" />
                  {t(
                    "Возможна продажа ниже себестоимости",
                    "Өздүк нарктан төмөн сатылышы мүмкүн",
                  )}{" "}
                  ·{" "}
                  {below
                    .slice(0, 3)
                    .map((item) => item.name)
                    .join(", ")}
                  {below.length > 3 && " +" + (below.length - 3)}
                </div>
              )}
              <Field
                label={t("Начало · Бишкек", "Башталышы · Бишкек")}
                className="min-w-0"
              >
                <Input
                  type="datetime-local"
                  value={draft.start}
                  onChange={(e) => change({ start: e.target.value })}
                />
              </Field>
              <Field
                label={t("Окончание · Бишкек", "Аякташы · Бишкек")}
                className="min-w-0"
              >
                <Input
                  type="datetime-local"
                  min={draft.start}
                  value={draft.end}
                  onChange={(e) => change({ end: e.target.value })}
                />
              </Field>
              {numeric(
                "limit",
                t(
                  "Лимит чеков · 0 без ограничений",
                  "Чектердин чеги · 0 чектөөсүз",
                ),
                0,
              )}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-emerald-800"
                  checked={draft.enabled}
                  onChange={(e) => change({ enabled: e.target.checked })}
                />
                {t(
                  "Включить акцию по расписанию",
                  "Акцияны график боюнча иштетүү",
                )}
              </label>
              <Field
                className="sm:col-span-2"
                label={t(
                  "Описание для покупателей",
                  "Кардарлар үчүн сүрөттөмө",
                )}
              >
                <Textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => change({ description: e.target.value })}
                />
              </Field>
              <Field label={t("Ссылка на баннер", "Баннердин шилтемеси")}>
                <Input
                  placeholder="https://"
                  pattern="https://.+|/demo/.+"
                  value={draft.image}
                  onChange={(e) => change({ image: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-emerald-800"
                  checked={draft.fullscreen}
                  onChange={(e) => change({ fullscreen: e.target.checked })}
                />
                {t("Показать на весь экран", "Толук экранда көрсөтүү")}
              </label>
            </fieldset>
            <div className="sticky -bottom-5 mt-4 border-t border-stone-100 bg-white py-3">
              <ErrorText>{error}</ErrorText>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="secondary" disabled={busy} onClick={close}>
                  {cancel}
                </Button>
                <Button type="submit" disabled={busy}>
                  {editing ? t("Сохранить", "Сактоо") : add}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
