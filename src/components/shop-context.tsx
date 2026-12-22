"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Plus,
  Ellipsis,
  Bell,
  BarChart3,
  ClipboardList,
  Home,
  Package,
  Settings,
  ShoppingBag,
  Store,
  Tags,
  Truck,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/auth";
import { LangSwitch, useT } from "@/lib/i18n";
import type { Product, Role, Shop, Stock } from "@/lib/types";
import { Select, Field, Input, Button, Modal, Logo, Spinner } from "./ui";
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
  const { t, lang } = useT();
  const [sheet, setSheet] = useState<"quick" | "more" | "adjust" | null>(null);
  const ky = lang === "ky";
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
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", shopId)
        .eq("status", "new"),
    ]);
    setProducts((p.data as Product[]) ?? []);
    const map: Record<string, Stock> = {};
    for (const r of (s.data as Stock[]) ?? []) map[r.product_id] = r;
    setStock(map);
    setNewOrders(o.count ?? 0);
  }, [shopId]);

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    (async () => {
      const [{ data: shopRow }, { data: member }] = await Promise.all([
        supabase.from("shops").select("*").eq("id", shopId).maybeSingle(),
        supabase
          .from("shop_members")
          .select("role")
          .eq("shop_id", shopId)
          .eq("user_id", session.user.id)
          .maybeSingle(),
      ]);
      if (!shopRow || !member) {
        setNotFound(true);
        return;
      }
      setShop(shopRow as Shop);
      setRole(member.role as Role);
      if ((shopRow as Shop).is_active) await refresh();
    })();
  }, [loading, session, shopId, router, refresh]);

  useEffect(() => {
    if (!shop?.is_active) return;
    let disposed = false;
    const timer = setInterval(async () => {
      const { count } = await supabase
        .from("orders")
        .select("id", { head: true, count: "exact" })
        .eq("shop_id", shop.id)
        .eq("status", "new");
      if (disposed || count === null || count === newOrders) return;
      if (
        count > newOrders &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        navigator.serviceWorker?.getRegistration().then((reg) =>
          reg?.showNotification(shop.name, {
            body: t("d.new_orders") + " · " + count,
            tag: shop.id,
          }),
        );
      }
      setNewOrders(count);
      void refresh();
    }, 30000);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [shop, newOrders, refresh, t]);

  const value = useMemo<ShopCtx | null>(
    () =>
      shop && role
        ? {
            shop,
            role,
            isOwner: role === "owner",
            products,
            stock,
            newOrders,
            refresh,
            setShop,
          }
        : null,
    [shop, role, products, stock, newOrders, refresh],
  );

  if (notFound) {
    return (
      <div className="p-10 text-center text-stone-500">
        {t("err.forbidden")} ·{" "}
        <Link className="text-emerald-800 underline" href="/app">
          {t("nav.shops")}
        </Link>
      </div>
    );
  }
  if (!value) return <Spinner />;
  if (!value.shop.is_active) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="mb-4 text-stone-700">{t("shops.inactive")}</p>
        <Link className="text-emerald-800 underline" href="/app">
          {t("nav.shops")}
        </Link>
      </div>
    );
  }

  const base = `/app/${shopId}`;
  const nav = [
    { href: base, label: t("nav.dashboard"), icon: Home },
    { href: `${base}/products`, label: t("nav.products"), icon: Package },
    { href: `${base}/purchases`, label: t("nav.purchases"), icon: Truck },
    { href: `${base}/sales`, label: t("nav.sales"), icon: ShoppingBag },
    {
      href: `${base}/orders`,
      label: t("nav.orders"),
      icon: ClipboardList,
      badge: newOrders,
    },
    { href: `${base}/reports`, label: t("nav.reports"), icon: BarChart3 },
    { href: `${base}/settings`, label: t("nav.settings"), icon: Settings },
    { href: `${base}/promotions`, label: ky ? "Акциялар" : "Акции", icon: Tags },
  ];
  const active = (href: string) =>
    href === base ? pathname === base : pathname.startsWith(href);
  // Bottom bar on phones shows the five most used sections
  const more = ky ? "Дагы" : "Ещё";
  const quick = ky ? "Аракеттер" : "Быстрые действия";
  const mobileNav = [nav[0], nav[1], nav[4]];
  const adjust = ky ? "Калдыкты оңдоо" : "Корректировка остатков";
  const adjustmentButton = value.isOwner && (
    <button
      className="flex min-h-12 w-full items-center gap-2 text-left text-sm"
      onClick={() => setSheet("adjust")}
    >
      <Package size={17} />
      {adjust}
    </button>
  );
  const actions = [
    { ...nav[3], label: t("m.add_sale") },
    { ...nav[2], label: t("m.add_purchase") },
    ...(value.isOwner ? [{ ...nav[1], label: t("p.new") }] : []),
  ];

  return (
    <Ctx value={value}>
      <div className="min-h-screen lg:flex">
        <aside className="hidden sticky top-0 h-dvh overflow-auto w-60 shrink-0 border-r border-stone-200 bg-[#fffdf7] lg:flex lg:flex-col">
          <div className="archa-masthead p-5 pb-16">
            <Link href="/app">
              <Logo className="text-2xl" />
            </Link>
            <div className="mt-3 truncate text-sm font-medium text-stone-800">
              {value.shop.name}
            </div>
            <div className="text-xs text-stone-500">
              {t(`role.${value.role}`)}
            </div>
          </div>
          <nav className="flex-1 space-y-1 p-3">
            <Link
              href={base + "/sales?new=1"}
              className="mb-2 flex min-h-11 items-center justify-center gap-2 rounded-full bg-emerald-900 text-sm font-semibold text-white"
            >
              <Plus size={17} />
              {t("m.add_sale")}
            </Link>
            <div className="px-3">{adjustmentButton}</div>
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active(n.href) ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm ${active(n.href) ? "bg-emerald-900 font-semibold text-white" : "text-stone-600 hover:bg-stone-50"}`}
              >
                <n.icon className="h-4 w-4" />
                <span className="flex-1">{n.label}</span>
                {n.badge ? (
                  <span className="rounded-full bg-emerald-800 px-1.5 text-xs text-white">
                    {n.badge}
                  </span>
                ) : null}
              </Link>
            ))}
            <a
              href={`/${value.shop.slug}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-stone-600 hover:bg-stone-50"
            >
              <Store className="h-4 w-4" /> {t("nav.catalog")} ↗
            </a>
          </nav>
          <div className="px-3 pb-2">
            <InstallAppButton className="w-full" />
          </div>
          <div className="flex items-center justify-between border-t border-stone-100 p-3">
            <LangSwitch />
            <button
              title={t("d.new_orders")}
              aria-label={t("d.new_orders")}
              className="p-2"
              onClick={async () => {
                if (
                  "Notification" in window &&
                  Notification.permission === "default"
                )
                  await Notification.requestPermission();
                router.push(base + "/orders");
              }}
            >
              <Bell size={18} />
            </button>
            <button
              type="button"
              className="text-sm text-stone-500 hover:text-stone-800"
              onClick={async () => {
                await supabase.auth.signOut();
                router.replace("/");
              }}
            >
              {t("nav.logout")}
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
          <OfflineBanner />
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-[#fffdf7]/95 px-4 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur lg:hidden">
            <Link href="/app" className="truncate font-medium">
              {value.shop.name}
            </Link>
            <div className="flex items-center gap-2">
              <button
                title={t("d.new_orders")}
                aria-label={t("d.new_orders")}
                className="p-2"
                onClick={async () => {
                  if (
                    "Notification" in window &&
                    Notification.permission === "default"
                  )
                    await Notification.requestPermission();
                  router.push(base + "/orders");
                }}
              >
                <Bell size={18} />
              </button>
            </div>
          </header>
          <main className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 overflow-hidden rounded-t-2xl border-t border-stone-200 bg-[#fffdf7] shadow-[0_-6px_24px_#123d320d] pb-[env(safe-area-inset-bottom)] lg:hidden">
          <button
            aria-label={quick}
            className="col-start-3 row-start-1 m-auto rounded-full bg-[#ffb569] p-3 text-emerald-950 shadow-sm"
            onClick={() => setSheet("quick")}
          >
            <Plus size={21} />
          </button>
          <button
            className={`col-start-5 row-start-1 flex flex-col items-center justify-center text-[11px] ${[nav[2], nav[3], nav[5], nav[6], nav[7]].some((n) => active(n.href)) ? "font-bold text-emerald-900 bg-emerald-50" : "text-stone-500"}`}
            onClick={() => setSheet("more")}
          >
            <Ellipsis size={21} />
            {more}
          </button>
          {mobileNav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${active(n.href) ? "text-emerald-900 font-bold bg-emerald-50" : "text-stone-500"}`}
            >
              <n.icon className="h-5 w-5" />
              <span className="max-w-full truncate px-1">{n.label}</span>
              {n.badge ? (
                <span className="absolute right-1/4 top-1 rounded-full bg-emerald-800 px-1 text-[10px] text-white">
                  {n.badge}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <Modal
          open={sheet === "more" || sheet === "quick"}
          onClose={() => setSheet(null)}
          title={sheet === "quick" ? quick : more}
        >
          {sheet === "more" && (
            <div className="flex items-center justify-between pb-2">
              <span>{ky ? "Тил" : "Язык"}</span>
              <LangSwitch />
            </div>
          )}
          {(sheet === "quick" ? actions : [nav[3], nav[2], nav[7], nav[5], nav[6]]).map(
            (n) => (
              <Link
                className="flex min-h-14 items-center gap-4 border-b border-stone-100 font-medium"
                key={n.href}
                href={n.href + (sheet === "quick" ? "?new=1" : "")}
                onClick={() => setSheet(null)}
              >
                <n.icon size={20} />
                {n.label}
              </Link>
            ),
          )}
          {sheet === "quick" && adjustmentButton}
          <button
            className="flex min-h-14 items-center gap-4"
            onClick={async () => {
              const url = location.origin + "/" + value.shop.slug;
              if (navigator.share)
                await navigator.share({ url }).catch(() => {});
              else prompt(t("s.catalog_link"), url);
            }}
          >
            <Store size={20} />
            {t("s.catalog_link")} ↗
          </button>
        </Modal>
        <Modal
          open={sheet === "adjust"}
          onClose={() => setSheet(null)}
          title={adjust}
        >
          <Adjustment done={() => setSheet(null)} />
        </Modal>
      </div>
    </Ctx>
  );
}

function Adjustment({ done }: { done: () => void }) {
  const { shop, products, refresh, stock } = useShop();
  const { lang, t } = useT();
  const ky = lang === "ky";
  const [id, pick] = useState("");
  const [size, choose] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const product = products.find((p) => p.id === id);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const delta = Number(data.get("delta"));
        if (!delta || busy) return;
        setBusy(true);
        const { error } = await supabase.from("adjustments").insert({
          shop_id: shop.id,
          product_id: id,
          size: size || null,
          delta,
          reason: data.get("reason"),
        });
        setBusy(false);
        if (error)
          return setError(
            error.message.includes("out_of_stock")
              ? t("err.out_of_stock")
              : error.message,
          );
        await refresh();
        done();
      }}
    >
      <Field label={t("m.product")}>
        <Select
          value={id}
          required
          onChange={(e) => {
            pick(e.target.value);
            choose("");
            setError("");
          }}
        >
          <option value="">{t("m.choose_product")}</option>
          {products
            .filter((p) => !p.is_archived)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </Select>
      </Field>
      {!!product?.sizes.length && (
        <Field label={t("p.sizes")}>
          <Select
            value={size}
            required
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">—</option>
            {product.sizes.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        </Field>
      )}
      {id && (
        <p>
          {ky ? "Бош калдыктар" : "Свободный остаток"} ·{" "}
          {size ? stock[id]?.variants?.[size] : stock[id]?.available}
        </p>
      )}
      <Field label={ky ? "Өзгөртүү (+3 же −2)" : "Изменение (+3 или −2)"}>
        <Input
          type="number"
          step="1"
          name="delta"
          required
          onChange={(e) =>
            e.target.setCustomValidity(
              e.target.valueAsNumber === 0 ? "≠ 0" : "",
            )
          }
        />
      </Field>
      <Field label={ky ? "Себеби" : "Причина"}>
        <Input name="reason" required maxLength={160} />
      </Field>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {t("a.save")}
      </Button>
    </form>
  );
}
