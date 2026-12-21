"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Copy, FileSpreadsheet } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { errKey } from "@/lib/format";
import { parseWorkbook, type ImportResult } from "@/lib/excel-import";
import type { Role, Shop } from "@/lib/types";
import { useShop } from "@/components/shop-context";
import { InstallAppButton } from "@/components/pwa";
import { Badge, Button, Card, ErrorText, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";

type Member = { user_id: string; email: string; role: Role };

export default function SettingsPage() {
  const { t } = useT();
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

  const catalogUrl = typeof window !== "undefined" ? `${window.location.origin}/${shop.slug}` : `/${shop.slug}`;

  const loadMembers = useCallback(async () => {
    const { data } = await supabase.rpc("list_members", { p_shop: shop.id });
    setMembers((data as Member[]) ?? []);
  }, [shop.id]);
  useEffect(() => { loadMembers(); }, [loadMembers]);

  async function saveShop(e: FormEvent) {
    e.preventDefault();
    setError(""); setMsg("");
    const patch = {
      name: form.name.trim(),
      description: form.description?.trim() || null,
      whatsapp: form.whatsapp?.replace(/\D/g, "") || null,
      telegram: form.telegram?.replace(/^@/, "").trim() || null,
      currency: form.currency.trim() || "сом",
    };
    const { data, error } = await supabase.from("shops").update(patch).eq("id", shop.id).select().single();
    if (error) { setError(t(errKey(error))); return; }
    setShop(data as Shop);
    setForm(data as Shop);
    setMsg(t("a.saved"));
  }

  async function addMember(e: FormEvent) {
    e.preventDefault();
    setMemberErr("");
    const { error } = await supabase.rpc("add_member", { p_shop: shop.id, p_email: email, p_role: role });
    if (error) { setMemberErr(t(errKey(error))); return; }
    setEmail("");
    loadMembers();
  }

  async function removeMember(userId: string) {
    if (!confirm(t("a.confirm_delete"))) return;
    await supabase.from("shop_members").delete().eq("shop_id", shop.id).eq("user_id", userId);
    loadMembers();
  }

  async function pickFile(f: File | undefined) {
    setParsed(null); setImportMsg(""); setImportErr("");
    if (!f) return;
    try {
      setParsed(await parseWorkbook(await f.arrayBuffer()));
    } catch (err) {
      setImportErr(String((err as Error).message ?? err));
    }
  }

  async function runImport() {
    if (!parsed) return;
    setImporting(true); setImportErr("");
    const { data, error } = await supabase.rpc("import_data", {
      p_shop: shop.id, p_products: parsed.products, p_purchases: parsed.purchases, p_sales: parsed.sales,
    });
    setImporting(false);
    if (error) { setImportErr(t(errKey(error))); return; }
    const r = data as { products: number; purchases: number; sales: number };
    setImportMsg(t("s.import_done", { p: r.products, pu: r.purchases, s: r.sales }));
    setParsed(null);
    refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.settings")} actions={<InstallAppButton />} />

      <Card className="p-5">
        <h2 className="mb-1 font-semibold">{t("s.catalog_link")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/${shop.slug}`} target="_blank" rel="noreferrer" className="break-all text-sm text-emerald-800 underline">{catalogUrl}</a>
          <Button variant="secondary" onClick={() => { navigator.clipboard.writeText(catalogUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            <Copy className="h-4 w-4" />{copied ? t("a.copied") : t("a.copy")}
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">{t("s.shop")}</h2>
        <form onSubmit={saveShop}>
          <fieldset disabled={!isOwner} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("shops.name")}><Input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label={t("s.currency")}><Input maxLength={10} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} /></Field>
              <Field label={t("s.whatsapp")}><Input inputMode="numeric" pattern="[0-9]{8,15}" value={form.whatsapp ?? ""} onChange={(e) => setForm({ ...form, whatsapp: e.target.value.replace(/\D/g, "") })} placeholder="996555123456" /></Field>
              <Field label={t("s.telegram")}><Input pattern="@?[A-Za-z0-9_]{4,32}" value={form.telegram ?? ""} onChange={(e) => setForm({ ...form, telegram: e.target.value })} placeholder="zirek_shop" /></Field>
            </div>
            <Field label={t("s.description")}><Textarea rows={3} maxLength={1000} value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <ErrorText>{error}</ErrorText>
            {msg && <p className="text-sm text-emerald-800">{msg}</p>}
            {isOwner && <Button type="submit">{t("a.save")}</Button>}
          </fieldset>
        </form>
      </Card>

      <Card className="p-5">
        <h2 className="mb-1 font-semibold">{t("s.members")}</h2>
        <p className="mb-4 text-xs text-stone-500">{t("s.member_hint")}</p>
        <ul className="mb-4 divide-y divide-stone-100">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between py-2 text-sm">
              <span>{m.email}</span>
              <span className="flex items-center gap-2">
                <Badge tone={m.role === "owner" ? "green" : "gray"}>{t(`role.${m.role}`)}</Badge>
                {isOwner && m.role === "staff" && <Button variant="ghost" onClick={() => removeMember(m.user_id)}>{t("s.remove")}</Button>}
              </span>
            </li>
          ))}
        </ul>
        {isOwner && (
          <form onSubmit={addMember} className="flex flex-wrap items-end gap-2">
            <Field label={t("s.add_member")} className="min-w-[14rem] flex-1">
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Select className="w-auto" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="staff">{t("role.staff")}</option>
              <option value="owner">{t("role.owner")}</option>
            </Select>
            <Button type="submit">{t("a.add")}</Button>
            <div className="w-full"><ErrorText>{memberErr}</ErrorText></div>
          </form>
        )}
      </Card>

      {isOwner && (
        <Card className="p-5">
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><FileSpreadsheet className="h-4 w-4" />{t("s.import")}</h2>
          <p className="mb-4 text-xs text-stone-500">{t("s.import_hint")}</p>
          <input type="file" accept=".xlsx" onChange={(e) => pickFile(e.target.files?.[0])}
            className="block text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-100 file:px-3 file:py-2 file:text-sm file:font-medium" />
          {parsed && (
            <div className="mt-4 space-y-3 rounded-lg bg-stone-50 p-4 text-sm">
              <p>{t("s.import_preview", { p: parsed.products.length, pu: parsed.purchases.length, s: parsed.sales.length })}</p>
              {parsed.skipped > 0 && <p className="text-stone-500">{t("s.import_skipped", { n: parsed.skipped })}</p>}
              <p className="text-amber-700">{t("s.import_warning")}</p>
              <Button onClick={runImport} disabled={importing || (!parsed.products.length && !parsed.purchases.length && !parsed.sales.length)}>
                {importing ? t("a.loading") : t("s.import_run")}
              </Button>
            </div>
          )}
          <div className="mt-3"><ErrorText>{importErr}</ErrorText></div>
          {importMsg && <p className="mt-3 text-sm text-emerald-800">{importMsg}</p>}
        </Card>
      )}
    </div>
  );
}
