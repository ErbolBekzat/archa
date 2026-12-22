"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { LangSwitch, useT } from "@/lib/i18n";
import { errKey } from "@/lib/format";
import { Button, Card, ErrorText, Field, Input, Logo } from "@/components/ui";

export default function LoginPage() {
  const { t } = useT();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "register") setMode("register");
    supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace("/app"); });
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setInfo("");
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/app");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: `${window.location.origin}/app` },
        });
        if (error) throw error;
        if (data.session) router.replace("/app");
        else setInfo(t("auth.check_email"));
      }
    } catch (err) {
      setError(t(errKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="archa-valley flex min-h-dvh flex-col items-center justify-center px-5 pt-10 pb-[20vh]">
      <div className="mb-6 flex w-full max-w-sm items-center justify-between">
        <Link href="/"><Logo className="text-2xl" /></Link>
        <LangSwitch />
      </div>
      <Card className="w-full max-w-sm p-6 sm:p-8">
        <h1 className="archa-heading mb-6">{mode === "login" ? t("auth.login") : t("auth.register")}</h1>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t("auth.email")}>
            <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label={t("auth.password")}>
            <Input type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <ErrorText>{error}</ErrorText>
          {info && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{info}</p>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? t("a.loading") : mode === "login" ? t("auth.login") : t("auth.register")}
          </Button>
        </form>
        <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); setInfo(""); }}
          className="mt-4 w-full text-center text-sm text-emerald-800 hover:underline">
          {mode === "login" ? t("auth.no_account") : t("auth.have_account")}
        </button>
      </Card>
    </div>
  );
}
