import { cacheLife, cacheTag } from "next/cache";
import { serverClient } from "./supabase";
import type { Catalog } from "./types";

export async function getCatalog(slug: string): Promise<Catalog | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`catalog:${slug}`);
  const { data, error } = await serverClient().rpc("get_catalog", { p_slug: slug });
  if (error) throw new Error(error.message);
  return (data as Catalog | null) ?? null;
}
