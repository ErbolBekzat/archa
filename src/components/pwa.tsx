"use client";

import { useEffect, useState } from "react";
import { Download, WifiOff } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Button, Modal } from "./ui";

/** Registers /sw.js in production builds */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/**
 * "Install app" button. Android/desktop Chrome: opens the browser's install dialog.
 * iPhone/iPad: shows how to add to the Home Screen (Safari has no install dialog).
 * Hidden when already installed or when the browser can't install.
 */
export function InstallAppButton({ className = "" }: { className?: string }) {
  const { t } = useT();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [showIos, setShowIos] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIos());
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BeforeInstallPromptEvent); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!deferred && !ios)) return null;

  async function install() {
    if (deferred) {
      await deferred.prompt();
      await deferred.userChoice;
      setDeferred(null);
    } else {
      setShowIos(true);
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={install} className={className}>
        <Download className="h-4 w-4" />{t("pwa.install")}
      </Button>
      <Modal open={showIos} onClose={() => setShowIos(false)} title={t("pwa.install")}>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-700">
          <li>{t("pwa.ios1")}</li>
          <li>{t("pwa.ios2")}</li>
          <li>{t("pwa.ios3")}</li>
        </ol>
      </Modal>
    </>
  );
}

/** Thin banner while the device is offline: entries can't be saved without internet */
export function OfflineBanner() {
  const { t } = useT();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  if (!offline) return null;
  return (
    <div className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-1.5 text-xs font-medium text-amber-900">
      <WifiOff className="h-3.5 w-3.5" />{t("pwa.offline")}
    </div>
  );
}
