"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Gift,
  ImagePlus,
  Percent,
  Plus,
  Tags,
  Pencil,
  Pause,
  Play,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { PHOTO_BUCKET, photoUrl, supabase } from "@/lib/supabase";
import { shrink } from "@/lib/image";
import { useT } from "@/lib/i18n";
import { money as fmtMoney } from "@/lib/format";
import { DEFAULT_TZ, dateTimeLabel, fromLocalInput, toLocalInput } from "@/lib/tz";
import type { PromotionRow } from "@/lib/shop-pricing";
import type { Collection } from "./collections-editor";
import { useShop } from "./shop-context";
import { Badge, Button, Card, Field, Input, Modal, Select, Textarea, ErrorText } from "./ui";

export type PromoStats = {
  promo_id: string;
  receipts: number;
  units: number;
  savings: number;
  revenue: number;
  profit: number;
  gift_cost: number;
};

type Draft = Omit<PromotionRow, "shop_id" | "created_at" | "sort_rank" | "starts_at" | "ends_at"> & {
  start: string;
  end: string;
  gift: string; // "productId|size"
  isNew: boolean;
};

const giftKey = (id: string | null, size: string | null) => (id ? `${id}|${size ?? ""}` : "");

export function PromotionsEditor({
  promos,
  stats,
  usage,
  collections,
  reload,
}: {
  promos: PromotionRow[];
  stats: PromoStats[];
  usage: Record<string, number>;
  collections: Collection[];
  reload: () => Promise<void>;
}) {
  const { lang } = useT();
  const ky = lang === "ky";
  const t = (ru: string, kg: string) => (ky ? kg : ru);
  const { shop, products: all, stock, isOwner } = useShop();
  const tz = shop.timezone || DEFAULT_TZ;
  const products = all.filter((p) => !p.is_archived);
  const money = (v: number) => fmtMoney(v, shop.currency);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [remove, setRemove] = useState<PromotionRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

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
    collection: t("Подборки", "Топтомдор"),
  };
  // Every sellable variant, for choosing a gift
  const variants = useMemo(
    () =>
      products.flatMap((p) =>
        (p.sizes.length ? p.sizes : [null]).map((size) => ({
          id: giftKey(p.id, size),
          label: [p.name, size].filter(Boolean).join(" · "),
          stock: size ? (stock[p.id]?.variants?.[size] ?? 0) : (stock[p.id]?.available ?? stock[p.id]?.stock ?? 0),
          cost: Number(p.unit_cost),
        })),
      ),
    [products, stock],
  );
  const variantLabel = (p: PromotionRow) =>
    variants.find((v) => v.id === giftKey(p.gift_product_id, p.gift_size))?.label ?? "—";

  const choices =
    draft?.scope === "category"
      ? Array.from(new Set(products.map((p) => p.category).filter(Boolean)), (name) => ({ name: name!, id: name! }))
      : draft?.scope === "collection"
        ? collections
        : products.map((p) => ({ id: p.id, name: p.name }));
  const targets = draft?.targets.filter((id) => choices.some((o) => o.id === id)) ?? [];
  const selected = products.filter((p) => {
    switch (draft?.scope) {
      case "all":
        return true;
      case "products":
        return targets.includes(p.id);
      case "category":
        return !!p.category && targets.includes(p.category);
      case "collection":
        return collections.some((c) => targets.includes(c.id) && c.products.includes(p.id));
      default:
        return false;
    }
  });
  const gift = variants.find((v) => v.id === draft?.gift);
  // Warn when the promotion could sell below cost
  const below = draft
    ? selected.filter((p) => {
        const price = Number(p.price);
        const off =
          draft.kind === "fixed"
            ? draft.value
            : draft.kind === "bundle"
              ? (price * draft.free) / (draft.buy + draft.free)
              : draft.kind === "gift"
                ? (gift?.cost ?? 0)
                : (price * draft.value) / 100;
        return price - off < Number(p.unit_cost);
      })
    : [];

  function create(): Draft {
    const start = new Date();
    const end = new Date(Date.now() + 7 * 86400000);
    return {
      id: crypto.randomUUID(),
      isNew: true,
      name: "",
      description: "",
      image: "",
      fullscreen: false,
      enabled: true,
      start: toLocalInput(start.toISOString(), tz),
      end: toLocalInput(end.toISOString(), tz),
      channel: "both",
      kind: "percent",
      value: 10,
      buy: 2,
      free: 1,
      minimum: 1000,
      gift: "",
      gift_product_id: null,
      gift_size: null,
      scope: "all",
      targets: [],
      usage_limit: 0,
    };
  }
  function open(p: PromotionRow): Draft {
    return {
      ...p,
      value: Number(p.value),
      minimum: Number(p.minimum),
      isNew: false,
      start: toLocalInput(p.starts_at, tz),
      end: toLocalInput(p.ends_at, tz),
      gift: giftKey(p.gift_product_id, p.gift_size),
    };
  }
  function change(patch: Partial<Draft>) {
    if (draft) setDraft({ ...draft, ...patch });
    setError("");
  }
  function close() {
    setDraft(null);
    setRemove(null);
    setError("");
  }
  async function run(action: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError("");
    const { error } = await action();
    setBusy(false);
    if (error) {
      setError(
        error.message.includes("violates foreign key")
          ? t("Подарок используется в продажах", "Белек сатууларда колдонулат")
          : t("Не удалось сохранить изменения.", "Өзгөртүүлөр сакталган жок."),
      );
      return false;
    }
    await reload();
    close();
    return true;
  }
  function submit() {
    if (!draft || !isOwner) return;
    if (!draft.name.trim()) return setError(t("Введите название.", "Аталышын жазыңыз."));
    if (draft.start && draft.end && draft.end <= draft.start)
      return setError(t("Окончание должно быть позже начала.", "Аяктоо убактысы башталыштан кийин болушу керек."));
    if (draft.scope !== "all" && !targets.length)
      return setError(t("Выберите хотя бы один вариант охвата.", "Кеминде бир вариантты тандаңыз."));
    if (draft.kind === "gift" && !gift) return setError(t("Выберите подарок.", "Белек тандаңыз."));
    const [giftId, giftSize] = draft.kind === "gift" ? draft.gift.split("|") : [null, null];
    const row = {
      id: draft.id,
      shop_id: shop.id,
      name: draft.name.trim(),
      description: draft.description.trim(),
      image: draft.image.trim(),
      fullscreen: draft.fullscreen,
      enabled: draft.enabled,
      starts_at: fromLocalInput(draft.start, tz),
      ends_at: fromLocalInput(draft.end, tz),
      channel: draft.channel,
      kind: draft.kind,
      value: draft.kind === "bundle" || draft.kind === "gift" ? 0 : draft.value,
      buy: draft.kind === "bundle" ? draft.buy : 0,
      free: draft.kind === "bundle" ? draft.free : 0,
      minimum: draft.kind === "minimum" ? draft.minimum : 0,
      gift_product_id: giftId || null,
      gift_size: giftSize || null,
      scope: draft.scope,
      targets: draft.scope === "all" ? [] : targets,
      usage_limit: draft.usage_limit,
    };
    return run(() =>
      draft.isNew ? supabase.from("promotions").insert(row) : supabase.from("promotions").update(row).eq("id", draft.id),
    );
  }
  async function upload(files: FileList | null) {
    if (!draft || !files?.length) return;
    setUploading(true);
    try {
      const path = `${shop.id}/promos/${crypto.randomUUID()}.webp`;
      const { error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, await shrink(files[0], 1600), { contentType: "image/webp" });
      if (error) throw error;
      change({ image: path });
    } catch {
      setError(t("Не удалось загрузить фото.", "Сүрөт жүктөлгөн жок."));
    } finally {
      setUploading(false);
    }
  }
  function numeric(key: "value" | "buy" | "free" | "minimum" | "usage_limit", label: string, min = 1, max?: number) {
    if (!draft) return null;
    return (
      <Field label={label}>
        <Input
          type="number"
          required
          min={min}
          max={max}
          step={key === "value" || key === "minimum" ? "0.01" : "1"}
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
        <p className="text-sm text-stone-500">
          {t(
            "Если подходят несколько акций, покупатель получает самую выгодную комбинацию. Итоги — по завершённым продажам.",
            "Бир нече акция туура келсе, кардар эң пайдалуу айкалышты алат. Жыйынтыктар — аяктаган сатуулар боюнча.",
          )}
        </p>
        {isOwner && (
          <Button disabled={busy} onClick={() => { setError(""); setDraft(create()); }}>
            <Plus size={17} />
            {add}
          </Button>
        )}
      </div>
      {!draft && !remove && <ErrorText>{error}</ErrorText>}
      {!promos.length && (
        <Card className="py-12 text-center">
          <Tags className="mx-auto mb-3 text-emerald-800" />
          {t("Пока нет акций", "Азырынча акциялар жок")}
        </Card>
      )}
      {promos.map((p) => {
        const s = stats.find((x) => x.promo_id === p.id);
        const used = usage[p.id] ?? 0;
        const stopped = !p.enabled,
          expired = !!p.ends_at && Date.parse(p.ends_at) < now,
          planned = !!p.starts_at && Date.parse(p.starts_at) > now,
          spent = p.usage_limit > 0 && used >= p.usage_limit;
        const Icon = p.kind === "gift" ? Gift : p.kind === "fixed" || p.kind === "bundle" ? Tags : Percent;
        const summary =
          p.kind === "bundle"
            ? p.buy + " + " + p.free
            : p.kind === "gift"
              ? variantLabel(p)
              : p.kind === "fixed"
                ? money(Number(p.value))
                : Number(p.value) + "%" + (p.kind === "minimum" ? " · ≥ " + money(Number(p.minimum)) : "");
        const metrics: [string, string | number][] = [
          [t("Чеки", "Чектер"), Number(s?.receipts ?? 0)],
          [t("Штук", "Даана"), Number(s?.units ?? 0)],
          [t("Скидки", "Арзандатуулар"), money(Number(s?.savings ?? 0))],
          [t("Выручка", "Түшүм"), money(Number(s?.revenue ?? 0))],
          [t("Прибыль", "Пайда"), money(Number(s?.profit ?? 0))],
          [t("Стоимость подарков", "Белектердин наркы"), money(Number(s?.gift_cost ?? 0))],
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
                    <h3 className="max-w-full text-base font-semibold">{p.name}</h3>
                    <Badge tone={stopped || expired ? "gray" : spent ? "amber" : planned ? "blue" : "green"}>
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
                    {channels[p.channel]} · {scopes[p.scope]} {p.scope !== "all" && "(" + p.targets.length + ")"}
                  </p>
                  <p className="mt-2 text-xs text-stone-500">
                    <CalendarDays size={14} className="mr-1 inline align-text-bottom" />
                    {!p.starts_at && !p.ends_at
                      ? t("Без ограничений по времени", "Убакыт чектөөсүз")
                      : (p.starts_at ? dateTimeLabel(p.starts_at, tz) : "…") +
                        " — " +
                        (p.ends_at ? dateTimeLabel(p.ends_at, tz) : "…")}
                    {p.usage_limit > 0 &&
                      " · " + t("Использовано", "Колдонулду") + " " + used + " / " + p.usage_limit}
                  </p>
                </div>
              </div>
              {isOwner && (
                <div className="flex flex-wrap gap-1">
                  <Button
                    variant="secondary"
                    className="!px-2.5"
                    disabled={busy}
                    onClick={() => run(() => supabase.from("promotions").update({ enabled: !p.enabled }).eq("id", p.id))}
                  >
                    {p.enabled ? <Pause size={15} /> : <Play size={15} />}
                    {p.enabled ? t("Пауза", "Токтотуу") : t("Включить", "Иштетүү")}
                  </Button>
                  <Button disabled={busy} variant="ghost" onClick={() => { setError(""); setDraft(open(p)); }}>
                    <Pencil size={15} />
                    {t("Изменить", "Өзгөртүү")}
                  </Button>
                  <Button
                    disabled={busy}
                    className="!px-2"
                    variant="ghost"
                    title={del}
                    aria-label={del + " " + p.name}
                    onClick={() => { setError(""); setRemove(p); }}
                  >
                    <Trash2 size={17} />
                  </Button>
                </div>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-3 border-t border-stone-100 bg-stone-50/70 p-4 sm:grid-cols-3 sm:px-5 lg:grid-cols-6">
              {metrics.map(([label, value], i) => (
                <div key={label}>
                  <dt className="text-xs text-stone-500">{label}</dt>
                  <dd
                    className={`mt-1 break-words text-sm font-semibold tabular-nums ${i === 4 ? (Number(s?.profit ?? 0) < 0 ? "text-red-700" : "text-emerald-800") : ""}`}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        );
      })}
      <Modal open={!!remove} onClose={() => !busy && close()} title={t("Удалить акцию?", "Акция өчүрүлсүнбү?")}>
        <p className="break-words text-sm">{remove?.name}</p>
        <p className="mt-2 text-xs text-stone-500">
          {t(
            "Прошлые продажи сохранятся, но в отчёте не будут привязаны к акции. Чтобы сохранить итоги, лучше поставьте на паузу.",
            "Мурунку сатуулар сакталат, бирок отчетто акцияга байланбайт. Жыйынтыктарды сактоо үчүн токтотуп коюңуз.",
          )}
        </p>
        <ErrorText>{error}</ErrorText>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={close}>
            {cancel}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => remove && run(() => supabase.from("promotions").delete().eq("id", remove.id))}
          >
            {del}
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!draft}
        onClose={() => !busy && close()}
        title={draft && !draft.isNew ? t("Изменить акцию", "Акцияны өзгөртүү") : add}
        wide
      >
        {draft && (
          <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm sm:grid-cols-2">
              <Field label={t("Название", "Аталышы")} className="sm:col-span-2">
                <Input required maxLength={80} value={draft.name} onChange={(e) => change({ name: e.target.value })} />
              </Field>
              <Field label={t("Тип акции", "Акциянын түрү")}>
                <Select
                  value={draft.kind}
                  onChange={(e) => change({ kind: e.target.value as Draft["kind"], value: 10 })}
                >
                  {Object.entries(kinds).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </Select>
              </Field>
              {draft.kind === "bundle" ? (
                <div className="grid grid-cols-2 gap-2">
                  {numeric("buy", t("Купить, шт.", "Сатып алуу, даана"), 1, 20)}
                  {numeric("free", t("Бесплатно, шт.", "Акысыз, даана"), 1, 20)}
                </div>
              ) : draft.kind === "gift" ? (
                <Field label={t("Подарок · остаток", "Белек · калдыгы")}>
                  <Select required value={draft.gift} onChange={(e) => change({ gift: e.target.value })}>
                    <option value="">{t("Выберите вариант", "Вариант тандаңыз")}</option>
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>{v.label} · {v.stock}</option>
                    ))}
                  </Select>
                </Field>
              ) : (
                numeric(
                  "value",
                  t("Скидка", "Арзандатуу") + (draft.kind === "fixed" ? ", " + shop.currency : ", %"),
                  0.01,
                  draft.kind === "fixed" ? undefined : 100,
                )
              )}
              {draft.kind === "minimum" && numeric("minimum", t("Чек от", "Чектин эң аз суммасы") + ", " + shop.currency, 0.01)}
              {draft.kind === "bundle" && (
                <p className="text-xs text-stone-500 sm:col-span-2">
                  {t("Бесплатны самые дешёвые позиции в наборе.", "Топтомдогу эң арзан товарлар акысыз.")}
                </p>
              )}
              {draft.kind === "fixed" && (
                <p className="text-xs text-stone-500 sm:col-span-2">
                  {t("Скидка на каждую штуку подходящих товаров.", "Ар бир даана товарга арзандатуу.")}
                </p>
              )}
              {draft.kind === "gift" && gift && gift.stock < 1 && (
                <p className="text-amber-800 sm:col-span-2">{t("Подарка нет в наличии.", "Белек кампада жок.")}</p>
              )}
              <Field label={t("Канал продаж", "Сатуу каналы")}>
                <Select value={draft.channel} onChange={(e) => change({ channel: e.target.value as Draft["channel"] })}>
                  {Object.entries(channels).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("На что действует акция", "Акция кайсы товарларга тиешелүү")}>
                <Select
                  value={draft.scope}
                  onChange={(e) => change({ scope: e.target.value as Draft["scope"], targets: [] })}
                >
                  {Object.entries(scopes).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </Select>
              </Field>
              {draft.scope !== "all" && (
                <div className="max-h-44 overflow-auto rounded-xl border border-stone-200 p-3 sm:col-span-2">
                  {!choices.length && t("Нет доступных вариантов", "Варианттар жок")}
                  {choices.map(({ id, name }) => (
                    <label key={id} className="flex items-center gap-2 py-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-emerald-800"
                        checked={targets.includes(id)}
                        onChange={(e) =>
                          change({ targets: e.target.checked ? [...targets, id] : targets.filter((x) => x !== id) })
                        }
                      />
                      {name}
                    </label>
                  ))}
                </div>
              )}
              {below.length > 0 && (
                <div role="status" className="rounded-xl bg-amber-50 p-3 text-amber-900 sm:col-span-2">
                  <TriangleAlert size={16} className="mr-2 inline" />
                  {t("Возможна продажа ниже себестоимости", "Өздүк нарктан төмөн сатылышы мүмкүн")} ·{" "}
                  {below.slice(0, 3).map((p) => p.name).join(", ")}
                  {below.length > 3 && " +" + (below.length - 3)}
                </div>
              )}
              <Field label={t("Начало", "Башталышы")} className="min-w-0">
                <Input type="datetime-local" value={draft.start} onChange={(e) => change({ start: e.target.value })} />
              </Field>
              <Field label={t("Окончание", "Аякташы")} className="min-w-0">
                <Input type="datetime-local" min={draft.start} value={draft.end} onChange={(e) => change({ end: e.target.value })} />
              </Field>
              {numeric("usage_limit", t("Лимит чеков · 0 без ограничений", "Чектердин чеги · 0 чектөөсүз"), 0)}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-emerald-800"
                  checked={draft.enabled}
                  onChange={(e) => change({ enabled: e.target.checked })}
                />
                {t("Включить акцию по расписанию", "Акцияны график боюнча иштетүү")}
              </label>
              <Field className="sm:col-span-2" label={t("Описание для покупателей", "Кардарлар үчүн сүрөттөмө")}>
                <Textarea rows={2} maxLength={300} value={draft.description} onChange={(e) => change({ description: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-stone-600">{t("Баннер", "Баннер")}</span>
                <div className="flex flex-wrap items-center gap-3">
                  {draft.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoUrl(draft.image)} alt="" className="h-20 w-36 rounded-lg object-cover" />
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 px-3 py-2">
                    <ImagePlus size={16} />
                    {uploading ? t("Загрузка…", "Жүктөлүүдө…") : t("Загрузить фото", "Сүрөт жүктөө")}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => { void upload(e.target.files); e.target.value = ""; }}
                    />
                  </label>
                  {draft.image && (
                    <Button variant="ghost" onClick={() => change({ image: "" })}>{del}</Button>
                  )}
                </div>
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-emerald-800"
                  checked={draft.fullscreen}
                  onChange={(e) => change({ fullscreen: e.target.checked })}
                />
                {t("Показать на весь экран при входе в каталог", "Каталогго киргенде толук экранда көрсөтүү")}
              </label>
            </fieldset>
            <div className="sticky -bottom-5 mt-4 border-t border-stone-100 bg-white py-3">
              <ErrorText>{error}</ErrorText>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="secondary" disabled={busy} onClick={close}>{cancel}</Button>
                <Button type="submit" disabled={busy || uploading}>
                  {draft.isNew ? add : t("Сохранить", "Сактоо")}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
