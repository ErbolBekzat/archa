import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/catalog";
import { CatalogView } from "./catalog-view";

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCatalog(slug);
  if (!data) return { title: "Archa" };
  return {
    title: { absolute: data.shop.name },
    description: data.shop.description ?? undefined,
    manifest: `/${data.shop.slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: data.shop.name, statusBarStyle: "default" },
  };
}

export default function CatalogPage({ params }: PageProps<"/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-6"><div className="h-8 w-48 animate-pulse rounded bg-stone-200" /></div>}>
      <CatalogLoader params={params} />
    </Suspense>
  );
}

async function CatalogLoader({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getCatalog(slug);
  if (!data) notFound();
  return <CatalogView data={data} />;
}
