import type { MetadataRoute } from "next";

const icons: MetadataRoute.Manifest["icons"] = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

/** Web app manifest. The admin app and each shop's catalog get their own, so a customer
 *  who installs a catalog opens that catalog, not the admin side. */
export function buildManifest(opts: { id: string; name: string; shortName: string; startUrl: string; scope: string; description?: string }) {
  const m: MetadataRoute.Manifest = {
    id: opts.id,
    name: opts.name,
    short_name: opts.shortName,
    description: opts.description,
    start_url: opts.startUrl,
    scope: opts.scope,
    display: "standalone",
    orientation: "portrait",
    background_color: "#fafaf9",
    theme_color: "#065f46",
    lang: "ru",
    icons,
  };
  return new Response(JSON.stringify(m), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
