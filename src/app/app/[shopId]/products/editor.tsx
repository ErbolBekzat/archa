"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ImagePlus, ArrowLeft, X } from "lucide-react";
import { PHOTO_BUCKET, photoUrl, supabase } from "@/lib/supabase";
import { shrink } from "@/lib/image";
import { useT } from "@/lib/i18n";
import { errKey, fmtDate, money, today } from "@/lib/format";
import type { Product } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  Input,
  Textarea,
} from "@/components/ui";

type Draft = Omit<Product, "unit_cost" | "price" | "shop_id"> & {
  sizesText: string;
  colorsText: string;
  specsText: string;
};

const list = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((s) => s.trim().replaceAll("·", "-"))
      .filter(Boolean),
  ),
];
/** Same variant keys the database derives: "Красный · 40", or just the colour / size */
export function variantKeys(colors: string[], sizes: string[]) {
  if (!colors.length) return sizes;
  if (!sizes.length) return colors;
  return colors.flatMap((c) => sizes.map((s) => `${c} · ${s}`));
}
const specsToText = (specs?: Record<string, string>) =>
  Object.entries(specs ?? {})
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
function textToSpecs(text: string) {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const at = line.indexOf(":");
    if (at < 1) continue;
    const key = line.slice(0, at).trim().slice(0, 40);
    const value = line.slice(at + 1).trim().slice(0, 120);
    if (key && value) out[key] = value;
  }
  return out;
}

const empty = (): Draft => ({
  id: crypto.randomUUID(),
  name: "",
  category: "",
  description: "",
  site_price: 0,
  delivery_cost: 0,
  markup: 0,
  sizes: [],
  sizesText: "",
  colorsText: "",
  specsText: "",
  photos: [],
  is_published: true,
  is_archived: false,
});


export default function ProductEditor({
  product,
  categories,
}: {
  product?: Product;
  categories: string[];
}) {
  const { t, lang } = useT();
  const ky = lang === "ky";
  const { shop, isOwner, stock, refresh } = useShop();
  const router = useRouter();
  const path = usePathname();
  const close = () => router.replace(path);
  const [draft, setDraft] = useState<Draft>(() =>
    product
      ? {
          ...product,
          // Products saved before colours existed only have `sizes`
          sizesText: (product.colors?.length || product.size_options?.length
            ? product.size_options ?? []
            : product.sizes
          ).join(", "),
          colorsText: (product.colors ?? []).join(", "),
          specsText: specsToText(product.specs),
        }
      : empty(),
  );
  const [isNew, setIsNew] = useState(!product);
  const [initial, setInitial] = useState<Record<string, number>>({});
  const [allocation, setAllocation] = useState(product?.allocation ?? {});
  const current = stock[draft.id];
  const sizeOptions = list(draft.sizesText);
  const colors = list(draft.colorsText);
  // Stock is kept per variant key (colour · size)
  const sizes = variantKeys(colors, sizeOptions);
  const legacy =
    current?.unassigned ??
    (product && !product.sizes.length ? current?.stock : 0) ??
    0;
  const distribute = legacy > 0 && !!sizes.length;
  const allocated = sizes.reduce(
    (total, size) => total + (Number(allocation[size]) || 0),
    0,
  );
  const counts = Object.fromEntries(
    sizes.map((size) => [size, Number(allocation[size]) || 0]),
  );
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  function set<K extends keyof Draft>(k: K, v: Draft[K]) {
    setDraft((d) => (d ? { ...d, [k]: v } : d));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy || uploading || !isOwner) return;

    if (!draft.name.trim() || price < 0) {
      setError(
        ky ? "Аталышын жана баасын текшериңиз" : "Проверьте название и цену",
      );
      return;
    }
    if (
      product?.sizes.some(
        (size) =>
          !sizes.includes(size) &&
          (current?.variants?.[size] || product.allocation?.[size]),
      )
    ) {
      setError(
        ky
          ? "Калдыгы бар өлчөмдү же түстү өчүрүүгө болбойт"
          : "Нельзя удалить размер или цвет с остатком",
      );
      return;
    }
    if (distribute && allocated !== legacy) {
      setError(
        ky
          ? "Бардык калдыктарды бөлүштүрүңүз"
          : "Распределите весь остаток по размерам",
      );
      return;
    }
    setBusy(true);
    setError("");
    const row = {
      id: draft.id,
      shop_id: shop.id,
      name: draft.name.trim(),
      barcode: draft.barcode?.trim() || null,
      threshold: draft.threshold ?? 3,
      featured: !!draft.featured,
      sort_rank: draft.sort_rank ?? 0,
      category: draft.category || null,
      description: draft.description || null,
      site_price: Number(draft.site_price) || 0,
      delivery_cost: Number(draft.delivery_cost) || 0,
      markup: Number(draft.markup) || 0,
      sizes,
      colors,
      size_options: sizeOptions,
      brand: draft.brand?.trim() || null,
      specs: textToSpecs(draft.specsText),
      photos: draft.photos,
      allocation: distribute ? counts : {},
      is_published: draft.is_published,
      is_archived: draft.is_archived,
    };
    const { error } = isNew
      ? await supabase.from("products").insert(row)
      : await supabase.from("products").update(row).eq("id", draft.id);

    if (error) {
      setBusy(false);
      setError(
        error.message.includes("shop_barcode")
          ? ky
            ? "Бул штрихкод колдонулууда"
            : "Этот штрихкод уже занят"
          : error.message.includes("bad size")
            ? ky
              ? "Өлчөмдөрдү текшериңиз"
              : "Проверьте размеры и резервы"
            : t(errKey(error)),
      );
      return;
    }
    setIsNew(false);
    const purchases = (sizes.length ? sizes : [""])
      .filter((size) => initial[size] > 0)
      .map((size) => ({
        shop_id: shop.id,
        product_id: draft.id,
        date: today(),
        size: size || null,
        qty: initial[size],
      }));
    const extra =
      isNew && purchases.length
        ? await supabase.from("purchases").insert(purchases)
        : null;
    await refresh();
    if (extra?.error) {
      setBusy(false);
      setError(
        (ky
          ? "Товар сакталды. Калдык сакталган жок. "
          : "Товар сохранён. Остаток не записан. ") + t(errKey(extra.error)),
      );
      return;
    }
    const deleted = product?.photos.filter(
      (photo) => !draft.photos.includes(photo),
    );
    if (deleted?.length)
      await supabase.storage.from(PHOTO_BUCKET).remove(deleted);
    close();
  }

  async function remove() {
    if (busy || !isOwner || !confirm(t("a.confirm_delete"))) return;
    setBusy(true);
    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", draft.id);
    if (error) {
      setBusy(false);
      setError(t(errKey(error)));
      return;
    }
    if (draft.photos.length)
      await supabase.storage.from(PHOTO_BUCKET).remove(draft.photos);
    close();
    refresh();
  }

  async function upload(files: FileList | null) {
    if (!draft || !files?.length) return;
    setUploading(true);
    setError("");
    const added: string[] = [];
    try {
      for (const f of Array.from(files).slice(0, 6 - draft.photos.length)) {
        const path = `${shop.id}/${draft.id}/${crypto.randomUUID()}.webp`;
        const blob = await shrink(f);
        const { error } = await supabase.storage
          .from(PHOTO_BUCKET)
          .upload(path, blob, { contentType: "image/webp" });
        if (error) throw error;
        added.push(path);
      }
    } catch (err) {
      setError(t(errKey(err)));
    }
    setUploading(false);
    if (added.length) set("photos", [...draft.photos, ...added]);
  }
  function removePhoto(path: string) {
    set(
      "photos",
      draft.photos.filter((photo) => photo !== path),
    );
    if (!product?.photos.includes(path))
      void supabase.storage.from(PHOTO_BUCKET).remove([path]);
  }

  const cost = draft
    ? (Number(draft.site_price) || 0) + (Number(draft.delivery_cost) || 0)
    : 0;
  const price = draft ? cost + (Number(draft.markup) || 0) : 0;

  return (
    <form onSubmit={save} className="mx-auto max-w-4xl space-y-4">
      <Button disabled={busy || uploading} variant="ghost" onClick={close}>
        <ArrowLeft size={17} />
        {t("nav.products")}
      </Button>
      <h1 className="break-words text-2xl font-semibold">
        {isNew ? t("p.new") : (product?.name ?? draft.name)}
      </h1>
      {!isOwner && (
        <p className="text-sm text-stone-500">{t("p.only_owner")}</p>
      )}
      {!isNew && (
        <Card className="space-y-4 p-4">
          <div className="grid grid-cols-3 gap-2 text-xs text-stone-500">
            {[
              [t("p.bought"), current?.bought],
              [t("p.sold"), current?.sold],
              [t("p.stock"), current?.stock],
            ].map(([label, n]) => (
              <div key={label}>
                {label}
                <b className="block text-xl text-emerald-950">{n ?? 0}</b>
              </div>
            ))}
          </div>
          {current?.available != null &&
            current.available !== current.stock && (
              <div className="text-sm text-stone-500">
                {ky ? "Сатууга бар" : "Доступно для продажи"} ·{" "}
                {current.available}
              </div>
            )}
          {!draft.is_archived && (
            <div className="flex gap-2">
              {["sales", "purchases"].map((kind) => (
                <Link
                  key={kind}
                  href={`/app/${shop.id}/${kind}?new=1&product=${draft.id}`}
                  className="flex-1 rounded-xl bg-emerald-50 py-3 text-center text-sm font-semibold text-emerald-900"
                >
                  {kind === "sales"
                    ? ky
                      ? "Сатуу"
                      : "Продать"
                    : ky
                      ? "Кабыл алуу"
                      : "Принять"}
                </Link>
              ))}
            </div>
          )}
          <History id={draft.id} />
        </Card>
      )}
      <fieldset disabled={!isOwner || busy} className="min-w-0 space-y-4">
        <Card className="space-y-4 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("p.name")}>
              <Input
                required
                maxLength={120}
                value={draft.name}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field label={t("p.category")}>
              <Input
                list="cats"
                maxLength={60}
                value={draft.category ?? ""}
                onChange={(e) => set("category", e.target.value)}
              />
              <datalist id="cats">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={ky ? "Бренд" : "Бренд"}>
              <Input
                maxLength={60}
                value={draft.brand ?? ""}
                onChange={(e) => set("brand", e.target.value)}
              />
            </Field>
            <Field label="Штрихкод">
              <Input
                maxLength={80}
                value={draft.barcode ?? ""}
                onChange={(e) => set("barcode", e.target.value)}
              />
            </Field>
          </div>
          <Field label={t("p.description")}>
            <Textarea
              rows={3}
              maxLength={2000}
              value={draft.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>
          <Field
            label={ky ? "Мүнөздөмөлөр" : "Характеристики"}
            hint={ky ? "Ар бир сапка: Материал: пахта" : "По одной в строке: Материал: хлопок"}
          >
            <Textarea
              rows={3}
              value={draft.specsText}
              onChange={(e) => set("specsText", e.target.value)}
              placeholder={ky ? "Материал: пахта\nӨлкө: Түркия" : "Материал: хлопок\nСтрана: Турция"}
            />
          </Field>

          <div>
            <span className="mb-1 block text-xs font-medium text-stone-600">
              {t("p.photos")}
            </span>
            <div className="flex flex-wrap gap-2">
              {draft.photos.map((ph) => (
                <div key={ph} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoUrl(ph)}
                    alt=""
                    className="h-24 w-24 rounded-lg object-cover"
                  />
                  {isOwner && (
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => removePhoto(ph)}
                      aria-label={t("a.delete")}
                      className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {isOwner && draft.photos.length < 6 && (
                <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-stone-300 text-xs text-stone-500 hover:border-emerald-700">
                  <ImagePlus className="h-5 w-5" />
                  {uploading ? t("p.uploading") : t("p.add_photo")}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      upload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        </Card>
        <Card className="space-y-4 p-4 sm:p-6">
          <h2 className="font-semibold">
            {ky ? "Баа жана маржа" : "Цена и маржа"}
          </h2>
          <div className="grid items-end grid-cols-3 gap-2">
            <Field label={t("p.site_price")}>
              <Input
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={draft.site_price}
                onChange={(e) =>
                  set("site_price", e.target.value as unknown as number)
                }
              />
            </Field>
            <Field label={t("p.delivery")}>
              <Input
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={draft.delivery_cost}
                onChange={(e) =>
                  set("delivery_cost", e.target.value as unknown as number)
                }
              />
            </Field>
            <Field label={t("p.markup")}>
              <Input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={draft.markup}
                onChange={(e) =>
                  set("markup", e.target.value as unknown as number)
                }
              />
            </Field>
          </div>

          <div className="flex flex-wrap justify-between gap-3 rounded-xl bg-emerald-50 p-4 text-xs text-emerald-900">
            <div>
              {t("p.cost")}
              <b className="block text-base">{money(cost, shop.currency)}</b>
            </div>
            <div>
              {t("p.price")}
              <b className="block text-base">{money(price, shop.currency)}</b>
            </div>
            <div>
              Маржа
              <b className="block text-base">
                {price > 0
                  ? money((100 * (price - cost)) / price, "") + "%"
                  : "—"}
              </b>
            </div>
          </div>
        </Card>
        <Card className="space-y-4 p-4 sm:p-6">
          <h2 className="font-semibold">
            {ky ? "Өлчөмдөр жана калдык" : "Размеры и остатки"}
          </h2>
          <Field label={ky ? "Түстөр (үтүр менен)" : "Цвета (через запятую)"}>
            <Input
              value={draft.colorsText}
              onChange={(e) => set("colorsText", e.target.value)}
              placeholder={ky ? "Кара, Ак" : "Чёрный, Белый"}
            />
          </Field>
          <Field label={t("p.sizes")}>
            <Input
              value={draft.sizesText}
              onChange={(e) => set("sizesText", e.target.value)}
              placeholder="S, M, L, XL"
            />
          </Field>

          {isOwner && (
            <div className="flex flex-wrap gap-2">
              {["XS", "S", "M", "L", "XL", "XXL"].map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={sizeOptions.includes(size)}
                  className="min-w-10 rounded-lg border border-stone-200 p-2 text-sm aria-pressed:bg-emerald-900 aria-pressed:text-white"
                  onClick={() =>
                    set(
                      "sizesText",
                      (sizeOptions.includes(size)
                        ? sizeOptions.filter((s) => s !== size)
                        : [...sizeOptions, size]
                      ).join(", "),
                    )
                  }
                >
                  {size}
                </button>
              ))}
            </div>
          )}
          {isNew && (
            <p className="text-sm text-stone-500">
              {ky
                ? "Баштапкы калдык бүгүнкү кириш катары жазылат"
                : "Начальный остаток запишется как поступление за сегодня"}
            </p>
          )}
          {distribute && (
            <p className="text-sm text-amber-800">
              {ky
                ? "Өлчөмдөргө бөлүштүрүү"
                : "Распределите остаток без размера"}{" "}
              · {allocated} / {legacy}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {(sizes.length ? sizes : isNew ? [""] : []).map((size) => {
              const label =
                size || (ky ? "Баштапкы калдык" : "Начальный остаток");
              return (
                <div
                  key={size}
                  className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3 text-sm"
                >
                  <span className="min-w-0 break-words font-medium">
                    {label}
                  </span>
                  {!isNew && (
                    <Badge tone="green">{current?.variants?.[size] ?? 0}</Badge>
                  )}
                  {(isNew || distribute) && (
                    <Input
                      aria-label={label}
                      className="max-w-24"
                      type="number"
                      min="0"
                      inputMode="numeric"
                      placeholder="0"
                      value={Number((isNew ? initial : allocation)[size]) || ""}
                      onChange={(e) =>
                        (isNew ? setInitial : setAllocation)((old) => ({
                          ...old,
                          [size]: Number(e.target.value),
                        }))
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
          <Field label={ky ? "Аз калдык чеги" : "Порог низкого остатка"}>
            <Input
              type="number"
              min="0"
              inputMode="numeric"
              value={draft.threshold ?? 3}
              onChange={(e) => set("threshold", Number(e.target.value))}
            />
          </Field>
        </Card>
        <Card className="space-y-4 p-4 sm:p-6">
          <h2 className="font-semibold">{t("nav.catalog")}</h2>
          <Field label={ky ? "Каталогдогу тартиби" : "Порядок в каталоге"}>
            <Input
              type="number"
              min="0"
              inputMode="numeric"
              value={draft.sort_rank ?? 0}
              onChange={(e) => set("sort_rank", Number(e.target.value))}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!draft.featured}
              onChange={(e) => set("featured", e.target.checked)}
            />
            {ky ? "Сунушталган товар" : "Рекомендованный товар"}
          </label>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.is_published}
                onChange={(e) => set("is_published", e.target.checked)}
              />{" "}
              {t("p.published")}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.is_archived}
                onChange={(e) => set("is_archived", e.target.checked)}
              />{" "}
              {t("p.archived")}
            </label>
          </div>
        </Card>
        {!isNew && isOwner && (
          <Button variant="danger" disabled={uploading} onClick={remove}>
            {t("a.delete")}
          </Button>
        )}
      </fieldset>
      {isOwner && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 space-y-2 rounded-xl border border-stone-200 bg-white p-3 shadow-lg lg:bottom-3">
          <ErrorText>{error}</ErrorText>
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm text-emerald-900">
              {money(price, shop.currency)}
            </strong>
            <Button type="submit" disabled={busy || uploading}>
              {busy ? t("a.loading") : t("a.save")}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

type RecordRow = {
  id: string;
  date: string;
  created_at: string;
  qty: number;
  size?: string;
  sale: boolean;
};

function History({ id }: { id: string }) {
  const { lang, t } = useT();
  const [rows, setRows] = useState<RecordRow[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all(
      ["sales", "purchases"].map(async (kind) => {
        const { data, error } = await supabase
          .from(kind)
          .select("id,date,created_at,qty,size")
          .eq("product_id", id)
          .order("date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(10);
        if (error) throw error;
        return data.map((row) => ({ ...row, sale: kind === "sales" }));
      }),
    )
      .then((groups) => {
        if (active)
          setRows(
            groups
              .flat()
              .sort(
                (a, b) =>
                  b.date.localeCompare(a.date) ||
                  b.created_at.localeCompare(a.created_at),
              )
              .slice(0, 10),
          );
      })
      .catch((e) => {
        if (active) setError(t(errKey(e)));
      });
    return () => {
      active = false;
    };
  }, [id, t]);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">
        {lang === "ky" ? "Акыркы операциялар" : "Последние операции"}
      </summary>
      <ErrorText>{error}</ErrorText>
      {!error && !rows && t("a.loading")}
      {rows?.length === 0 &&
        (lang === "ky" ? "Операциялар жок" : "Операций пока нет")}
      {rows?.map((row) => (
        <div
          key={row.id}
          className="mt-2 flex justify-between border-t border-stone-100 py-2"
        >
          <span>{fmtDate(row.date)}</span>
          <span>
            {t(row.sale ? "nav.sales" : "nav.purchases")} {row.size}
          </span>
          <b>
            {row.sale ? "−" : "+"}
            {row.qty}
          </b>
        </div>
      ))}
    </details>
  );
}
