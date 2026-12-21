# Archa

Inventory tracking + public catalog for small shops (multi-shop SaaS).
Next.js 16 · Supabase (Postgres, Auth, Storage) · Tailwind · RU/KG interface.

## What it does

- **Products** with site price + delivery + markup → cost and store price, sizes, photos, categories.
- **Purchases and sales** store their own unit cost/price at the moment they are recorded,
  so changing a price never rewrites past months. Discounts per sale.
- **Stock, profit and monthly reports** are computed by database views (`product_stock`,
  `product_monthly`, `monthly_summary`) — no hand-maintained totals.
- **Public catalog** at `/<shop-slug>`: photos, sizes, cart, orders via form, WhatsApp or Telegram.
  Shows only “in stock / out of stock”, never counts.
- **Orders** land in the admin side; “Sold” turns an order into sales rows.
- **Roles**: owner (everything) and staff (record purchases/sales/orders; no price changes, no deletes).
- **Platform admin** (`/admin`): list all shops and switch them on/off (manual billing for now).
- **Excel import** from the sheets «Товары», «Поступления», «Продажи».

## Data isolation

Every table has `shop_id` and row-level security. Customers never touch tables directly:
the catalog and ordering go through `get_catalog` / `place_order` (security-definer functions
that expose only published products and validate every order line).

## Setup

1. Apply `supabase/migrations/*.sql` to a Supabase project (in order).
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
3. `npm install && npm run dev`

Make yourself platform admin after signing up:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = 'you@example.com';
```

## Promotions, collections, shop profile, colours (Phase 1)

- Promotions: % off, fixed off, buy X get Y, second item, gift, minimum spend; dates in the
  shop's time zone, channel (online / till), usage limit. `src/lib/pricing.ts` picks the
  combination that saves the customer most; gifts stack, one per receipt. Tests: `tests/pricing.test.ts`.
- The till prices in the browser (staff are trusted members). Catalog orders are priced only by
  `/api/order` on the server and saved with `place_order_priced` (service role only).
- Each sale / order line stores its own discount and promotion → `promotion_stats` view.
- Colours: products have `colors` and `size_options`; the database derives the variant keys
  in `sizes` ("Красный · 40") that stock, the till and orders already use.

## Deploy (Vercel)

1. Import the GitHub repo in Vercel.
2. Add env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the
   server-only `SUPABASE_SERVICE_ROLE_KEY` (needed for catalog orders).
3. In Supabase → Authentication → URL Configuration, set **Site URL** to the Vercel domain
   and add `https://<domain>/**` to Redirect URLs (needed for email confirmation links).

## Retail upgrade

Back up the database and test on staging first. Existing installations through 0002 need
`supabase/migrations/0003_retail.sql` before serving the new interface. Deploy together
during a maintenance window since older clients omit sizes on sales and purchases.

- Review open orders before migration. Every open order reserves stock until cancellation
  or completion, including old orders. Reconcile stale orders and negative balances first.
- For each existing sized product open the editor and distribute the legacy balance across
  sizes. Historical rows remain unchanged. Unallocated units cannot be ordered by size.
  Excel imports have no size column. Use the register for new sized movements.
- Physical stock includes owner corrections. Available stock subtracts active reservations.
  Corrections do not change purchase or sales history or historical monthly cash figures.
- The storefront uses cached catalog reads. Checkout validates availability again.
  Pickup and delivery instructions are stored in the order comment.
- Barcode scanning requires HTTPS and BarcodeDetector. Manual entry works without a camera.
  The bell requests permission for notifications while the app is open. Checks run every
  30 seconds and browsers may throttle background tabs.
- The landing demo uses local state and sample photos from images.unsplash.com
  (source photo IDs are the filenames in public/demo). No live orders are sent.

Run `supabase/tests/retail.sql` on a disposable migrated database with a signed-in
authenticated test user and a free shop slot. It rolls back its data.
