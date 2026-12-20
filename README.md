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

## Deploy (Vercel)

1. Import the GitHub repo in Vercel.
2. Add env vars `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. In Supabase → Authentication → URL Configuration, set **Site URL** to the Vercel domain
   and add `https://<domain>/**` to Redirect URLs (needed for email confirmation links).
