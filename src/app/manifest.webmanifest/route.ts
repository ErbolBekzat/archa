import { buildManifest } from "@/lib/manifest";

export function GET() {
  return buildManifest({
    id: "/app",
    name: "Archa — учёт товаров",
    shortName: "Archa",
    startUrl: "/app",
    scope: "/",
    description: "Поступления, продажи, остатки и заказы магазина",
  });
}
