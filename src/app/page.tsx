"use client";

import Link from "next/link";
import { LangSwitch, useT } from "@/lib/i18n";
import { Logo } from "@/components/ui";

export default function Landing() {
  const { t } = useT();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Logo />
        <div className="flex items-center gap-3">
          <LangSwitch />
          <Link href="/login" className="text-sm font-medium text-stone-700 hover:text-stone-900">{t("auth.login")}</Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-20 pt-12 sm:pt-20">
        <h1 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-stone-900 sm:text-5xl">
          {t("app.tagline")}
        </h1>
        <p className="mt-5 max-w-xl text-base text-stone-600 sm:text-lg">{t("app.sub")}</p>
        <Link href="/login?mode=register"
          className="mt-8 inline-flex rounded-lg bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900">
          {t("app.start")}
        </Link>

        <div className="mt-16 grid gap-4 sm:grid-cols-2">
          {(["app.f1", "app.f2", "app.f3", "app.f4"] as const).map((k, i) => (
            <div key={k} className="rounded-xl border border-stone-200 bg-white p-5">
              <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-800">{i + 1}</div>
              <p className="font-medium text-stone-800">{t(k)}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
