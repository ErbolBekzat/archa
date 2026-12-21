"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BarChart3, ClipboardList, Home, Package, Settings, ShoppingBag, Store, Truck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/auth";
import { LangSwitch, useT } from "@/lib/i18n";
import type { Product, Role, Shop, Stock } from "@/lib/types";
import { Logo, Spinner } from "./ui";
import { InstallAppButton, OfflineBanner } from "./pwa";

interface ShopCtx {
  shop: Shop;
  role: Role;
  isOwner: boolean;
  products: Product[];
  stock: Record<string, Stock>;
  newOrders: number;
  refresh: () => Promise<void>;
  setShop: (s: Shop) => void;
}

const Ctx = createContext<ShopCtx | null>(null);

export function useShop() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useShop outside ShopShell");
  return c;
}

export function ShopShell({ children }: { children: ReactNode }) {
  const { shopId } = useParams<{ shopId: string }>();
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();
  const { session, loading } = useSession();
  const [shop, setShop] = useState<Shop | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [stock, setStock] = useState<Record<string, Stock>>({});
  const [newOrders, setNewOrders] = useState(0);
  const [notFound, setNotFound] = useState(false);

  const refresh = useCallback(async () => {
    const [p, s, o] = await Promise.all([
      supabase.from("products").select("*").eq("shop_id", shopId).order("name"),
      supabase.from("product_stock").select("*").eq("shop_id", shopId),
      supabase.from("orders").select("id", { count: "exact", head: true }).eq("shop_id", shopId).eq("status", "new"),
    ]);
    setProducts((p.data as Product[]) ?? []);
    const map: Record<string, Stock> = {};
    for (const r of (s.data as Stock[]) ?? []) map[r.product_id] = r;
    setStock(map);
    setNewOrders(o.count ?? 0);
  }, [shopId]);

  useEffect(() => {
    if (loading) return;
    if (!session) { router.replace("/login"); return; }
    (async () => {
      const [{ data: shopRow }, { data: member }] = await Promise.all([
        supabase.from("shops").select("*").eq("id", shopId).maybeSingle(),
        supabase.from("shop_members").select("role").eq("shop_id", shopId).eq("user_id", session.user.id).maybeSingle(),
      ]);
      if (!shopRow || !member) { setNotFound(true); return; }
      setShop(shopRow as Shop);
      setRole(member.role as Role);
      if ((shopRow as Shop).is_active) await refresh();
    })();
  }, [loading, session, shopId, router, refresh]);

  const value = useMemo<ShopCtx | null>(() => shop && role ? {
    shop, role, isOwner: role === "owner", products, stock, newOrders, refresh, setShop,
  } : null, [shop, role, products, stock, newOrders, refresh]);

  if (notFound) {
    return <div className="p-10 text-center text-stone-500">{t("err.forbidden")} · <Link className="text-emerald-800 underline" href="/app">{t("nav.shops")}</Link></div>;
  }
  if (!value) return <Spinner />;
  if (!value.shop.is_active) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="mb-4 text-stone-700">{t("shops.inactive")}</p>
        <Link className="text-emerald-800 underline" href="/app">{t("nav.shops")}</Link>
      </div>
    );
  }

  const base = `/app/${shopId}`;
  const nav = [
    { href: base, label: t("nav.dashboard"), icon: Home },
    { href: `${base}/products`, label: t("nav.products"), icon: Package },
    { href: `${base}/purchases`, label: t("nav.purchases"), icon: Truck },
    { href: `${base}/sales`, label: t("nav.sales"), icon: ShoppingBag },
    { href: `${base}/orders`, label: t("nav.orders"), icon: ClipboardList, badge: newOrders },
    { href: `${base}/reports`, label: t("nav.reports"), icon: BarChart3 },
    { href: `${base}/settings`, label: t("nav.settings"), icon: Settings },
  ];
  const active = (href: string) => href === base ? pathname === base : pathname.startsWith(href);
  // Bottom bar on phones shows the five most used sections
  const mobileNav = [nav[0], nav[2], nav[3], nav[4], nav[1]];

  return (
    <Ctx value={value}>
      <div className="min-h-screen lg:flex">
        <aside className="hidden w-60 shrink-0 border-r border-stone-200 bg-white lg:flex lg:flex-col">
          <div className="border-b border-stone-100 p-4">
            <Link href="/app"><Logo /></Link>
            <div className="mt-3 truncate text-sm font-medium text-stone-800">{value.shop.name}</div>
            <div className="text-xs text-stone-500">{t(`role.${value.role}`)}</div>
          </div>
          <nav className="flex-1 space-y-0.5 p-2">
            {nav.map((n) => (
              <Link key={n.href} href={n.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${active(n.href) ? "bg-emerald-50 font-medium text-emerald-900" : "text-stone-600 hover:bg-stone-50"}`}>
                <n.icon className="h-4 w-4" />
                <span className="flex-1">{n.label}</span>
                {n.badge ? <span className="rounded-full bg-emerald-800 px-1.5 text-xs text-white">{n.badge}</span> : null}
              </Link>
            ))}
            <a href={`/${value.shop.slug}`} target="_blank" rel="noreferrer"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-stone-600 hover:bg-stone-50">
              <Store className="h-4 w-4" /> {t("nav.catalog")} ↗
            </a>
          </nav>
          <div className="px-3 pb-2"><InstallAppButton className="w-full" /></div>
          <div className="flex items-center justify-between border-t border-stone-100 p-3">
            <LangSwitch />
            <button type="button" className="text-sm text-stone-500 hover:text-stone-800"
              onClick={async () => { await supabase.auth.signOut(); router.replace("/"); }}>{t("nav.logout")}</button>
          </div>
        </aside>

        <div className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
          <OfflineBanner />
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-white/95 px-4 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur lg:hidden">
            <Link href="/app" className="truncate font-medium">{value.shop.name}</Link>
            <div className="flex items-center gap-2">
              <LangSwitch />
              <Link href={`${base}/reports`} className="rounded-md p-1.5 text-stone-600 hover:bg-stone-100" aria-label={t("nav.reports")}><BarChart3 className="h-5 w-5" /></Link>
              <Link href={`${base}/settings`} className="rounded-md p-1.5 text-stone-600 hover:bg-stone-100" aria-label={t("nav.settings")}><Settings className="h-5 w-5" /></Link>
            </div>
          </header>
          <main className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {mobileNav.map((n) => (
            <Link key={n.href} href={n.href}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${active(n.href) ? "text-emerald-800" : "text-stone-500"}`}>
              <n.icon className="h-5 w-5" />
              <span className="max-w-full truncate px-1">{n.label}</span>
              {n.badge ? <span className="absolute right-1/4 top-1 rounded-full bg-emerald-800 px-1 text-[10px] text-white">{n.badge}</span> : null}
            </Link>
          ))}
        </nav>
      </div>
    </Ctx>
  );
}
