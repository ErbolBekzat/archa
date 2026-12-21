import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import { LangProvider } from "@/lib/i18n";
import { ServiceWorkerRegister } from "@/components/pwa";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Archa — учёт товаров и каталог", template: "%s · Archa" },
  description: "Учёт поступлений, продаж, остатков и прибыли плюс онлайн-каталог для клиентов.",
  applicationName: "Archa",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Archa", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#065f46", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="min-h-full bg-stone-50 text-stone-900">
        <LangProvider>{children}</LangProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
