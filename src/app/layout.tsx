import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Archa — учёт товаров и каталог", template: "%s · Archa" },
  description: "Учёт поступлений, продаж, остатков и прибыли плюс онлайн-каталог для клиентов.",
};

export const viewport: Viewport = { themeColor: "#065f46" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="min-h-full bg-stone-50 text-stone-900">
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
