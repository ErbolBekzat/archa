import { getCatalog } from "@/lib/catalog";
import { buildManifest } from "@/lib/manifest";

export async function GET(_req: Request, ctx: RouteContext<"/[slug]/manifest.webmanifest">) {
  const { slug } = await ctx.params;
  const data = await getCatalog(slug);
  if (!data) return new Response("Not found", { status: 404 });
  return buildManifest({
    id: `/${data.shop.slug}`,
    name: data.shop.name,
    shortName: data.shop.name.slice(0, 12),
    startUrl: `/${data.shop.slug}`,
    scope: `/${data.shop.slug}`,
    description: data.shop.description ?? undefined,
  });
}
