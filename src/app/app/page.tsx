"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/auth";
import { LangSwitch, useT } from "@/lib/i18n";
import { errKey } from "@/lib/format";
import type { Role, Shop } from "@/lib/types";
import { Badge, Button, Card, ErrorText, Field, Input, Logo, Spinner } from "@/components/ui";
import { InstallAppButton } from "@/components/pwa";

type Membership = { role: Role; shops: Shop };

export default function ShopsPage() {
  const { t } = useT();
  const router = useRouter();
  const { session, loading } = useSession();
  const [list, setList] = useState<Membership[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data }, { data: admin }] = await Promise.all([
      supabase.from("shop_members").select("role, shops(*)").order("created_at"),
      supabase.rpc("is_platform_admin"),
    ]);
    setList((data as unknown as Membership[]) ?? []);
    setIsAdmin(Boolean(admin));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!session) { router.replace("/login"); return; }
    load();
  }, [loading, session, router, load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const { data, error } = await supabase.rpc("create_shop", { p_slug: slug, p_name: name });
    setBusy(false);
    if (error) { setError(t(errKey(error))); return; }
    router.push(`/app/${data}`);
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/");
  }

  if (loading || !session || list === null) return <Spinner />;

  return (
    <div className="archa-valley min-h-dvh px-4 pt-6 pb-[30vh] [&>*]:mx-auto [&>*]:max-w-2xl">
      <header className="mb-8 flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <LangSwitch />
          {isAdmin && <Link href="/admin" className="text-sm text-stone-600 hover:text-stone-900">{t("nav.admin")}</Link>}
          <Button variant="ghost" onClick={logout}>{t("nav.logout")}</Button>
        </div>
      </header>

      <InstallAppButton className="mb-6 w-full sm:w-auto" />
      <h1 className="archa-heading mb-5">{t("nav.shops")}</h1>
      {list.length === 0 && <p className="mb-4 text-sm text-stone-500">{t("shops.none")}</p>}
      <div className="space-y-2">
        {list.map((m) => (
          <Link key={m.shops.id} href={`/app/${m.shops.id}`}>
            <Card className="flex items-center justify-between gap-3 p-5 transition hover:border-emerald-700/40 hover:shadow-md">
              <div>
                <div className="font-medium">{m.shops.name}</div>
                <div className="text-xs text-stone-500">/{m.shops.slug}</div>
              </div>
              <div className="flex gap-2">
                {!m.shops.is_active && <Badge tone="red">{t("ad.disabled")}</Badge>}
                <Badge tone={m.role === "owner" ? "green" : "gray"}>{t(`role.${m.role}`)}</Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="mt-8 p-6">
        <h2 className="mb-4 font-semibold">{t("shops.create")}</h2>
        <form onSubmit={create} className="space-y-4">
          <Field label={t("shops.name")}>
            <Input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Zirek" />
          </Field>
          <Field label={t("shops.slug")} hint={t("shops.slug_hint")}>
            <div className="flex items-center gap-1 text-sm text-stone-500">
              <span className="shrink-0">{typeof window !== "undefined" ? window.location.host : ""}/</span>
              <Input required pattern="[a-z0-9][a-z0-9\-]{2,39}" value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="zirek" />
            </div>
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy}>{busy ? t("a.loading") : t("shops.create")}</Button>
        </form>
      </Card>
    </div>
  );
}
