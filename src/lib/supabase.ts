import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Browser client: keeps the signed-in session in localStorage. Row-level security does the access control. */
export const supabase = createClient(url, key);

/** Stateless client for server-side public reads (the catalog). */
export function serverClient() {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const PHOTO_BUCKET = "product-photos";

export function photoUrl(path: string) {
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return `${url}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}
