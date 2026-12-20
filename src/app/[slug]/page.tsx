import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cacheLife, cacheTag } from "next/cache";
import { serverClient } from "@/lib/supabase";
import type { Catalog } from "@/lib/types";
import { CatalogView } from "./catalog-view";

async function getCatalog(slug: string): Promise<Catalog | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`catalog:${slug}`);
  const { data, error } = await serverClient().rpc("get_catalog", { p_slug: slug });
  if (error) throw new Error(error.message);
  return (data as Catalog | null) ?? null;
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCatalog(slug);
  if (!data) return { title: "Archa" };
  return { title: data.shop.name, description: data.shop.description ?? undefined };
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
