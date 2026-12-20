"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ImagePlus, Plus, X } from "lucide-react";
import { PHOTO_BUCKET, photoUrl, supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { errKey, money } from "@/lib/format";
import type { Product } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import { Badge, Button, Card, ErrorText, Field, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";

type Draft = Omit<Product, "unit_cost" | "price" | "shop_id"> & { sizesText: string };

const empty = (): Draft => ({
  id: crypto.randomUUID(), name: "", category: "", description: "", site_price: 0, delivery_cost: 0, markup: 0,
  sizes: [], sizesText: "", photos: [], is_published: true, is_archived: false,
});

/** Shrink photos in the browser before upload (max 1200px, WebP) */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("image"))), "image/webp", 0.85));
}

export default function ProductsPage() {
  const { t } = useT();
  const { shop, isOwner, products, stock, refresh } = useShop();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))].sort() as string[], [products]);
  const list = products.filter((p) =>
    (showArchived || !p.is_archived) &&
    (!cat || p.category === cat) &&
    (!q || p.name.toLowerCase().includes(q.toLowerCase())));

  function open(p?: Product) {
    setError("");
    if (p) { setDraft({ ...p, category: p.category ?? "", description: p.description ?? "", sizesText: p.sizes.join(", ") }); setIsNew(false); }
    else { setDraft(empty()); setIsNew(true); }
  }

  function set<K extends keyof Draft>(k: K, v: Draft[K]) {
    setDraft((d) => (d ? { ...d, [k]: v } : d));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setBusy(true); setError("");
    const row = {
      id: draft.id, shop_id: shop.id, name: draft.name, category: draft.category || null, description: draft.description || null,
      site_price: Number(draft.site_price) || 0, delivery_cost: Number(draft.delivery_cost) || 0, markup: Number(draft.markup) || 0,
      sizes: draft.sizesText.split(",").map((s) => s.trim()).filter(Boolean), photos: draft.photos,
      is_published: draft.is_published, is_archived: draft.is_archived,
    };
    const { error } = isNew
      ? await supabase.from("products").insert(row)
      : await supabase.from("products").update(row).eq("id", draft.id);
    setBusy(false);
    if (error) { setError(t(errKey(error))); return; }
    setIsNew(false);
    setDraft(null);
    refresh();
  }

  async function remove() {
    if (!draft || !confirm(t("a.confirm_delete"))) return;
    const { error } = await supabase.from("products").delete().eq("id", draft.id);
    if (error) { setError(t(errKey(error))); return; }
    if (draft.photos.length) await supabase.storage.from(PHOTO_BUCKET).remove(draft.photos);
    setDraft(null);
    refresh();
  }

  async function upload(files: FileList | null) {
    if (!draft || !files?.length) return;
    setUploading(true); setError("");
    const added: string[] = [];
    try {
      for (const f of Array.from(files).slice(0, 6)) {
        const path = `${shop.id}/${draft.id}/${crypto.randomUUID()}.webp`;
        const blob = await shrink(f);
        const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: "image/webp" });
        if (error) throw error;
        added.push(path);
      }
    } catch (err) {
      setError(t(errKey(err)));
    }
    setUploading(false);
    if (added.length) {
      const photos = [...draft.photos, ...added];
      set("photos", photos);
      if (!isNew) await supabase.from("products").update({ photos }).eq("id", draft.id);
    }
  }

  async function removePhoto(path: string) {
    if (!draft) return;
    const photos = draft.photos.filter((p) => p !== path);
    set("photos", photos);
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    if (!isNew) await supabase.from("products").update({ photos }).eq("id", draft.id);
  }

  const cost = draft ? (Number(draft.site_price) || 0) + (Number(draft.delivery_cost) || 0) : 0;
  const price = draft ? cost + (Number(draft.markup) || 0) : 0;

  return (
    <div>
      <PageHeader title={t("nav.products")} actions={isOwner && <Button onClick={() => open()}><Plus className="h-4 w-4" />{t("p.new")}</Button>} />
      {!isOwner && <p className="mb-3 text-xs text-stone-500">{t("p.only_owner")}</p>}

      <div className="mb-4 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder={t("a.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        {categories.length > 0 && (
          <Select className="max-w-[12rem]" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">{t("p.category")}: {t("a.all")}</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </Select>
        )}
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> {t("p.show_archived")}
        </label>
      </div>

      <Card className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th></th><th>{t("p.name")}</th><th className="num">{t("p.cost")}</th><th className="num">{t("p.price")}</th>
              <th className="num">{t("p.stock")}</th><th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const st = stock[p.id]?.stock ?? 0;
              return (
                <tr key={p.id} onClick={() => open(p)} className="cursor-pointer hover:bg-stone-50">
                  <td className="w-12">
                    {p.photos[0]
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={photoUrl(p.photos[0])} alt="" className="h-10 w-10 rounded-md object-cover" />
                      : <div className="h-10 w-10 rounded-md bg-stone-100" />}
                  </td>
                  <td>
                    <div className="font-medium">{p.name}</div>
                    {p.category && <div className="text-xs text-stone-500">{p.category}</div>}
                  </td>
                  <td className="num">{money(p.unit_cost, "")}</td>
                  <td className="num font-medium">{money(p.price, "")}</td>
                  <td className={`num font-medium ${st < 0 ? "text-red-700" : st === 0 ? "text-stone-400" : ""}`}>{st}</td>
                  <td className="text-right">
                    {p.is_archived ? <Badge>{t("p.archived")}</Badge> : !p.is_published ? <Badge tone="amber">{t("p.hidden")}</Badge> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Modal open={!!draft} onClose={() => setDraft(null)} title={isNew ? t("p.new") : draft?.name ?? ""} wide>
        {draft && (
          <form onSubmit={save} className="space-y-4">
            <fieldset disabled={!isOwner} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("p.name")}><Input required maxLength={120} value={draft.name} onChange={(e) => set("name", e.target.value)} /></Field>
                <Field label={t("p.category")}>
                  <Input list="cats" maxLength={60} value={draft.category ?? ""} onChange={(e) => set("category", e.target.value)} />
                  <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                </Field>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Field label={t("p.site_price")}><Input type="number" min={0} step="0.01" inputMode="decimal" value={draft.site_price} onChange={(e) => set("site_price", e.target.value as unknown as number)} /></Field>
                <Field label={t("p.delivery")}><Input type="number" min={0} step="0.01" inputMode="decimal" value={draft.delivery_cost} onChange={(e) => set("delivery_cost", e.target.value as unknown as number)} /></Field>
                <Field label={t("p.markup")}><Input type="number" step="0.01" inputMode="decimal" value={draft.markup} onChange={(e) => set("markup", e.target.value as unknown as number)} /></Field>
              </div>
              <div className="flex gap-6 rounded-lg bg-stone-50 px-4 py-3 text-sm">
                <div><span className="text-stone-500">{t("p.cost")}: </span><b>{money(cost, shop.currency)}</b></div>
                <div><span className="text-stone-500">{t("p.price")}: </span><b className="text-emerald-800">{money(price, shop.currency)}</b></div>
              </div>
              <Field label={t("p.sizes")}><Input value={draft.sizesText} onChange={(e) => set("sizesText", e.target.value)} placeholder="S, M, L, XL" /></Field>
              <Field label={t("p.description")}><Textarea rows={3} maxLength={2000} value={draft.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>

              <div>
                <span className="mb-1 block text-xs font-medium text-stone-600">{t("p.photos")}</span>
                <div className="flex flex-wrap gap-2">
                  {draft.photos.map((ph) => (
                    <div key={ph} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrl(ph)} alt="" className="h-24 w-24 rounded-lg object-cover" />
                      {isOwner && (
                        <button type="button" onClick={() => removePhoto(ph)} aria-label={t("a.delete")}
                          className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"><X className="h-3.5 w-3.5" /></button>
                      )}
                    </div>
                  ))}
                  {isOwner && (
                    <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-stone-300 text-xs text-stone-500 hover:border-emerald-700">
                      <ImagePlus className="h-5 w-5" />
                      {uploading ? t("p.uploading") : t("p.add_photo")}
                      <input type="file" accept="image/*" multiple className="hidden" disabled={uploading}
                        onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-5 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={draft.is_published} onChange={(e) => set("is_published", e.target.checked)} /> {t("p.published")}</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={draft.is_archived} onChange={(e) => set("is_archived", e.target.checked)} /> {t("p.archived")}</label>
              </div>
            </fieldset>

            {!isNew && stock[draft.id] && (
              <div className="flex gap-5 text-sm text-stone-600">
                <span>{t("p.bought")}: <b>{stock[draft.id].bought}</b></span>
                <span>{t("p.sold")}: <b>{stock[draft.id].sold}</b></span>
                <span>{t("p.stock")}: <b>{stock[draft.id].stock}</b></span>
              </div>
            )}

            <ErrorText>{error}</ErrorText>
            {isOwner && (
              <div className="flex justify-between gap-2 pt-2">
                {!isNew ? <Button variant="danger" onClick={remove}>{t("a.delete")}</Button> : <span />}
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setDraft(null)}>{t("a.cancel")}</Button>
                  <Button type="submit" disabled={busy || uploading}>{busy ? t("a.loading") : t("a.save")}</Button>
                </div>
              </div>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
