"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Copy,
  FileSpreadsheet,
  Palette,
  Store,
  Users,
  Truck,
  Contact,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { errKey } from "@/lib/format";
import { parseWorkbook, type ImportResult } from "@/lib/excel-import";
import type { Role, Shop } from "@/lib/types";
import { GalleryEditor, ScheduleEditor, VerifiedNote } from "@/components/profile-fields";
import { useShop } from "@/components/shop-context";
import { InstallAppButton } from "@/components/pwa";
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";

type Member = { user_id: string; email: string; role: Role };

export default function SettingsPage() {
  const { t, lang } = useT();
  const ky = lang === "ky";
  const { shop, isOwner, setShop, refresh } = useShop();
  const [form, setForm] = useState<Shop>(shop);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [memberErr, setMemberErr] = useState("");
  const [parsed, setParsed] = useState<ImportResult | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [importErr, setImportErr] = useState("");
  const [importing, setImporting] = useState(false);

  const [saving, setSaving] = useState(false);
  const brand = form.brand ?? {};
  function updateBrand(key: string, value: string) {
    setForm({ ...form, brand: { ...brand, [key]: value } });
  }

  function brandField(key: string, label: string, placeholder: string) {
    const image = key === "logo" || key === "cover";
    return (
      <Field label={label}>
        <Input
          type={image ? "url" : "text"}
          maxLength={image ? 2048 : 250}
          pattern={
            image
              ? "https://.+"
              : key === "instagram"
                ? "@?[A-Za-z0-9_.]{1,30}"
                : undefined
          }
          placeholder={placeholder}
          value={brand[key] ?? ""}
          onChange={(e) => updateBrand(key, e.target.value)}
        />
      </Field>
    );
  }

  const catalogUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/${shop.slug}`
      : `/${shop.slug}`;

  const loadMembers = useCallback(async () => {
    const { data } = await supabase.rpc("list_members", { p_shop: shop.id });
    setMembers((data as Member[]) ?? []);
  }, [shop.id]);
  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  async function saveShop(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    if (!form.name.trim()) {
      setError(ky ? "Дүкөндүн атын жазыңыз" : "Введите название магазина");
      return;
    }
    setSaving(true);
    const patch = {
      brand: Object.fromEntries(
        Object.entries(brand)
          .map(([key, value]) => [
            key,
            key === "instagram" ? value.trim().replace(/^@/, "") : value.trim(),
          ])
          .filter(([, value]) => value),
      ),
      name: form.name.trim(),
      description: form.description?.trim() || null,
      whatsapp: form.whatsapp?.replace(/\D/g, "") || null,
      telegram: form.telegram?.replace(/^@/, "").trim() || null,
      currency: form.currency.trim() || "сом",
      schedule: form.schedule?.length === 7 ? form.schedule : [],
      gallery: form.gallery ?? [],
      timezone: form.timezone || "Asia/Bishkek",
    };
    const { data, error } = await supabase
      .from("shops")
      .update(patch)
      .eq("id", shop.id)
      .select()
      .single();
    setSaving(false);
    if (error) {
      setError(t(errKey(error)));
      return;
    }
    setShop(data as Shop);
    setForm(data as Shop);
    setMsg(t("a.saved"));
  }

  async function addMember(e: FormEvent) {
    e.preventDefault();
    setMemberErr("");
    const { error } = await supabase.rpc("add_member", {
      p_shop: shop.id,
      p_email: email,
      p_role: role,
    });
    if (error) {
      setMemberErr(t(errKey(error)));
      return;
    }
    setEmail("");
    loadMembers();
  }

  async function removeMember(userId: string) {
    if (!confirm(t("a.confirm_delete"))) return;
    setMemberErr("");
    const { error } = await supabase
      .from("shop_members")
      .delete()
      .eq("shop_id", shop.id)
      .eq("user_id", userId);
    if (error) {
      setMemberErr(t(errKey(error)));
      return;
    }
    loadMembers();
  }

  async function pickFile(f: File | undefined) {
    setParsed(null);
    setImportMsg("");
    setImportErr("");
    if (!f) return;
    try {
      setParsed(await parseWorkbook(await f.arrayBuffer()));
    } catch (err) {
      setImportErr(String((err as Error).message ?? err));
    }
  }

  async function runImport() {
    if (!parsed) return;
    setImporting(true);
    setImportErr("");
    const { data, error } = await supabase.rpc("import_data", {
      p_shop: shop.id,
      p_products: parsed.products,
      p_purchases: parsed.purchases,
      p_sales: parsed.sales,
    });
    setImporting(false);
    if (error) {
      setImportErr(t(errKey(error)));
      return;
    }
    const r = data as { products: number; purchases: number; sales: number };
    setImportMsg(
      t("s.import_done", { p: r.products, pu: r.purchases, s: r.sales }),
    );
    setParsed(null);
    refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("nav.settings")} actions={<InstallAppButton />} />

      <nav className="flex flex-wrap gap-2 text-sm font-medium text-emerald-900">
        {[
          ["profile", t("s.shop")],
          ["brand", ky ? "Дизайн" : "Оформление"],
          ["contacts", ky ? "Байланыш" : "Контакты"],
          ["team", t("s.members")],
          ...(isOwner ? [["import", t("s.import")]] : []),
        ].map(([id, title]) => (
          <a
            key={id}
            href={`#${id}`}
            className="rounded-full border border-emerald-900/10 bg-white px-4 py-2 hover:bg-emerald-50"
          >
            {title}
          </a>
        ))}
      </nav>
      <Card className="p-5">
        <h2 className="mb-1 font-semibold">{t("s.catalog_link")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/${shop.slug}`}
            target="_blank"
            rel="noreferrer"
            className="break-all text-sm text-emerald-800 underline"
          >
            {catalogUrl}
          </a>
          <Button
            variant="secondary"
            onClick={() => {
              navigator.clipboard
                ?.writeText(catalogUrl)
                .then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
                .catch(() => window.prompt(t("a.copy"), catalogUrl));
            }}
          >
            <Copy className="h-4 w-4" />
            {copied ? t("a.copied") : t("a.copy")}
          </Button>
        </div>
      </Card>

      <form
        onSubmit={saveShop}
        onChange={() => {
          setMsg("");
          setError("");
        }}
      >
        <fieldset disabled={!isOwner || saving} className="min-w-0 space-y-5">
          <Card className="space-y-4 p-5">
            <h2
              id="profile"
              className="flex scroll-mt-24 items-center gap-2 font-semibold"
            >
              <Store size={18} />
              {t("s.shop")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <Field label={t("shops.name")}>
                <Input
                  required
                  maxLength={80}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label={t("s.currency")}>
                <Input
                  maxLength={10}
                  value={form.currency}
                  onChange={(e) =>
                    setForm({ ...form, currency: e.target.value })
                  }
                />
              </Field>
            </div>
            <Field label={t("s.description")}>
              <Textarea
                rows={3}
                maxLength={1000}
                value={form.description ?? ""}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </Field>
          </Card>
          <Card className="p-5">
            <h2
              id="brand"
              className="mb-4 flex scroll-mt-24 items-center gap-2 font-semibold"
            >
              <Palette size={18} />
              {ky ? "Витринанын дизайны" : "Оформление витрины"}
            </h2>
            <div className="grid items-start gap-5 md:grid-cols-[1.3fr_1fr]">
              <div className="space-y-4">
                {brandField(
                  "logo",
                  ky ? "Логотиптин шилтемеси" : "Ссылка на логотип",
                  "https://…/logo.png",
                )}
                {brandField(
                  "cover",
                  ky ? "Мукабанын шилтемеси" : "Ссылка на обложку",
                  "https://…/cover.jpg",
                )}
                <Field label={ky ? "Негизги түс" : "Основной цвет"}>
                  <span className="flex items-center gap-3">
                    <input
                      type="color"
                      className="h-10 w-14 cursor-pointer rounded-lg border border-stone-200 p-1"
                      value={brand.accent || "#065f46"}
                      onChange={(e) => updateBrand("accent", e.target.value)}
                    />
                    <span className="font-mono text-sm uppercase">
                      {brand.accent || "#065f46"}
                    </span>
                  </span>
                </Field>
              </div>
              <div className="overflow-hidden rounded-2xl border border-stone-200">
                <div
                  className="h-28 bg-cover bg-center"
                  style={{
                    backgroundColor: brand.accent || "#065f46",
                    backgroundImage: brand.cover?.startsWith("https://")
                      ? `url(${JSON.stringify(brand.cover)})`
                      : undefined,
                  }}
                />
                <div className="px-4 pb-4">
                  <div
                    className="relative -mt-7 mb-2 grid size-14 place-items-center rounded-full border-4 border-white bg-emerald-50 bg-cover bg-center text-xl font-bold text-emerald-900"
                    style={{
                      backgroundImage: brand.logo?.startsWith("https://")
                        ? `url(${JSON.stringify(brand.logo)})`
                        : undefined,
                    }}
                  >
                    {!brand.logo && form.name.slice(0, 1)}
                  </div>
                  <div className="truncate font-semibold">{form.name}</div>
                  <p className="mt-1 line-clamp-2 text-sm break-words text-stone-500">
                    {form.description}
                  </p>
                </div>
              </div>
            </div>
          </Card>
          <Card className="space-y-4 p-5">
            <h2
              id="contacts"
              className="flex scroll-mt-24 items-center gap-2 font-semibold"
            >
              <Contact size={18} />
              {ky ? "Байланыш" : "Контакты"}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("s.whatsapp")}>
                <Input
                  inputMode="numeric"
                  pattern="[0-9]{8,15}"
                  value={form.whatsapp ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      whatsapp: e.target.value.replace(/\D/g, ""),
                    })
                  }
                  placeholder="996555123456"
                />
              </Field>
              <Field label={t("s.telegram")}>
                <Input
                  pattern="@?[A-Za-z0-9_]{4,32}"
                  value={form.telegram ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, telegram: e.target.value })
                  }
                  placeholder="zirek_shop"
                />
              </Field>
              {brandField("instagram", "Instagram", "@archa_shop")}
            </div>
            <ScheduleEditor
              value={form.schedule}
              timezone={form.timezone}
              onChange={(schedule) => setForm({ ...form, schedule })}
              onZone={(timezone) => setForm({ ...form, timezone })}
              ky={ky}
              disabled={!isOwner}
            />
            <GalleryEditor
              shopId={shop.id}
              value={form.gallery}
              onChange={(gallery) => setForm({ ...form, gallery })}
              ky={ky}
              disabled={!isOwner}
            />
            <VerifiedNote verified={shop.verified} ky={ky} />
            {brandField(
              "address",
              ky ? "Дарек" : "Адрес",
              ky ? "Шаар, көчө, үй" : "Город, улица, дом",
            )}
            <h2 className="flex items-center gap-2 border-t border-stone-100 pt-4 font-semibold">
              <Truck size={18} />
              {ky ? "Жеткирүү жана төлөм" : "Доставка и оплата"}
            </h2>
            {brandField(
              "delivery",
              ky ? "Жеткирүү" : "Доставка",
              ky ? "Баасы жана мөөнөтү" : "Стоимость и сроки",
            )}
            {brandField(
              "payment",
              ky ? "Төлөм" : "Оплата",
              ky ? "Накталай, карта" : "Наличными, картой",
            )}
          </Card>
          {isOwner && (
            <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-emerald-900/10 bg-white/95 p-3 shadow-sm backdrop-blur lg:bottom-4">
              <ErrorText>{error}</ErrorText>
              {msg && (
                <p role="status" className="text-sm text-emerald-800">
                  {msg}
                </p>
              )}
              <Button type="submit">
                {saving ? t("a.loading") : t("a.save")}
              </Button>
            </div>
          )}
        </fieldset>
      </form>

      <Card className="p-5">
        <h2
          id="team"
          className="mb-1 flex scroll-mt-24 items-center gap-2 font-semibold"
        >
          <Users size={18} />
          {t("s.members")}
        </h2>
        <p className="mb-4 text-xs text-stone-500">{t("s.member_hint")}</p>
        <ul className="mb-4 divide-y divide-stone-100">
          {members.map((m) => (
            <li
              key={m.user_id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm break-all"
            >
              <span>{m.email}</span>
              <span className="flex items-center gap-2">
                <Badge tone={m.role === "owner" ? "green" : "gray"}>
                  {t(`role.${m.role}`)}
                </Badge>
                {isOwner && m.role === "staff" && (
                  <Button
                    variant="ghost"
                    onClick={() => removeMember(m.user_id)}
                  >
                    {t("s.remove")}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {isOwner && (
          <form onSubmit={addMember} className="flex flex-wrap items-end gap-2">
            <Field label={t("s.add_member")} className="min-w-[14rem] flex-1">
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Select
              className="w-auto"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              <option value="staff">{t("role.staff")}</option>
              <option value="owner">{t("role.owner")}</option>
            </Select>
            <Button type="submit">{t("a.add")}</Button>
            <div className="w-full">
              <ErrorText>{memberErr}</ErrorText>
            </div>
          </form>
        )}
      </Card>

      {isOwner && (
        <Card className="p-5">
          <h2
            id="import"
            className="mb-1 flex scroll-mt-24 items-center gap-2 font-semibold"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {t("s.import")}
          </h2>
          <p className="mb-4 text-xs text-stone-500">{t("s.import_hint")}</p>
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => pickFile(e.target.files?.[0])}
            className="block max-w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-100 file:px-3 file:py-2 file:text-sm file:font-medium"
          />
          {parsed && (
            <div className="mt-4 space-y-3 rounded-lg bg-stone-50 p-4 text-sm">
              <p>
                {t("s.import_preview", {
                  p: parsed.products.length,
                  pu: parsed.purchases.length,
                  s: parsed.sales.length,
                })}
              </p>
              {parsed.skipped > 0 && (
                <p className="text-stone-500">
                  {t("s.import_skipped", { n: parsed.skipped })}
                </p>
              )}
              <p className="text-amber-700">{t("s.import_warning")}</p>
              <Button
                onClick={runImport}
                disabled={
                  importing ||
                  (!parsed.products.length &&
                    !parsed.purchases.length &&
                    !parsed.sales.length)
                }
              >
                {importing ? t("a.loading") : t("s.import_run")}
              </Button>
            </div>
          )}
          <div className="mt-3">
            <ErrorText>{importErr}</ErrorText>
          </div>
          {importMsg && (
            <p className="mt-3 text-sm text-emerald-800">{importMsg}</p>
          )}
        </Card>
      )}
    </div>
  );
}
