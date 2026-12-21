"use client";

import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { fmtDate } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  Logo,
  PageHeader,
  Spinner,
} from "@/components/ui";

type Row = {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  verified?: boolean;
  created_at: string;
  owner_email: string | null;
  products: number;
  sales: number;
};

export default function AdminPage() {
  const { t } = useT();
  const router = useRouter();
  const { session, loading } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const { data: ok } = await supabase.rpc("is_platform_admin");
    setAllowed(Boolean(ok));
    if (!ok) return;
    const { data } = await supabase.rpc("admin_list_shops");
    setRows((data as Row[]) ?? []);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    load();
  }, [loading, session, router, load]);

  async function verify(r: Row) {
    await supabase.rpc("admin_set_shop_verified", {
      p_shop: r.id,
      p_verified: !r.verified,
    });
    load();
  }

  async function toggle(r: Row) {
    await supabase.rpc("admin_set_shop_active", {
      p_shop: r.id,
      p_active: !r.is_active,
    });
    load();
  }

  if (allowed === false)
    return (
      <p className="p-10 text-center text-stone-500">{t("ad.no_access")}</p>
    );
  if (!rows) return <Spinner />;

  return (
    <div className="mx-auto max-w-5xl px-5 py-6">
      <div className="mb-6 flex items-center justify-between">
        <Logo />
        <Link href="/app" className="text-sm text-emerald-800">
          {t("nav.shops")}
        </Link>
      </div>
      <PageHeader title={`${t("nav.admin")} · ${rows.length}`} />
      <Card className="divide-y divide-stone-100 lg:hidden">
        {rows.map((r) => (
          <section key={r.id} className="space-y-2 p-4 text-sm wrap-anywhere">
            <h2 className="font-semibold">
              {r.name}{" "}
              <a className="text-emerald-800" href={`/${r.slug}`}>
                /{r.slug}
              </a>
            </h2>
            <p>
              {r.owner_email} · {fmtDate(r.created_at)}
            </p>
            <p>
              {t("nav.products")} · {r.products} / {t("nav.sales")} · {r.sales}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={r.is_active ? "green" : "red"}>
                {r.is_active ? t("ad.active") : t("ad.disabled")}
              </Badge>
<Button variant="ghost" onClick={() => verify(r)} title={r.verified ? "Снять значок «Проверен»" : "Выдать значок «Проверен»"}>
                  <BadgeCheck size={16} className={r.verified ? "text-emerald-700" : "text-stone-300"} />
                  {r.verified ? "Проверен" : "Не проверен"}
                </Button>
                <Button
                variant={r.is_active ? "danger" : "secondary"}
                onClick={() => toggle(r)}
              >
                {r.is_active ? t("ad.disable") : t("ad.enable")}
              </Button>
            </div>
          </section>
        ))}
      </Card>
      <Card className="hidden lg:block overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>{t("shops.name")}</th>
              <th>{t("ad.owner")}</th>
              <th>{t("ad.created")}</th>
              <th className="num">{t("nav.products")}</th>
              <th className="num">{t("nav.sales")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className="font-medium">{r.name}</div>
                  <a
                    className="text-xs text-emerald-800"
                    href={`/${r.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    /{r.slug}
                  </a>
                </td>
                <td className="text-stone-600">{r.owner_email}</td>
                <td className="whitespace-nowrap text-stone-500">
                  {fmtDate(r.created_at)}
                </td>
                <td className="num">{r.products}</td>
                <td className="num">{r.sales}</td>
                <td className="whitespace-nowrap text-right">
                  <Badge tone={r.is_active ? "green" : "red"}>
                    {r.is_active ? t("ad.active") : t("ad.disabled")}
                  </Badge>{" "}
                  <Button variant="ghost" onClick={() => verify(r)} title={r.verified ? "Снять значок «Проверен»" : "Выдать значок «Проверен»"}>
                  <BadgeCheck size={16} className={r.verified ? "text-emerald-700" : "text-stone-300"} />
                  {r.verified ? "Проверен" : "Не проверен"}
                </Button>
                <Button
                    variant={r.is_active ? "danger" : "secondary"}
                    onClick={() => toggle(r)}
                  >
                    {r.is_active ? t("ad.disable") : t("ad.enable")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
