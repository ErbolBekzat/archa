-- Archa: multi-shop inventory + public catalog
-- Every business row carries shop_id; row-level security keeps shops apart.
-- Purchases and sales store their own unit cost/price, so editing the price
-- list never rewrites past months.

create extension if not exists pgcrypto;

-- ───────────────────────── Shops & members ─────────────────────────

create table public.shops (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  name        text not null check (length(btrim(name)) between 1 and 80),
  description text check (length(description) <= 1000),
  whatsapp    text check (whatsapp ~ '^[0-9]{8,15}$'),           -- international digits, e.g. 996555123456
  telegram    text check (telegram ~ '^[A-Za-z0-9_]{4,32}$'),     -- username without @
  currency    text not null default 'сом' check (length(currency) <= 10),
  is_active   boolean not null default true,                       -- platform admin switch
  created_at  timestamptz not null default now()
);

create table public.shop_members (
  shop_id    uuid not null references public.shops(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);
create index shop_members_user_idx on public.shop_members(user_id);

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- Role of the current user in an ACTIVE shop (null if none / shop switched off)
create function public.shop_role(p_shop uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role
  from public.shop_members m
  join public.shops s on s.id = m.shop_id
  where m.shop_id = p_shop and m.user_id = auth.uid() and s.is_active
$$;

create function public.is_member(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.shop_role(p_shop) is not null
$$;

create function public.is_owner(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.shop_role(p_shop) = 'owner', false)
$$;

create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

-- ───────────────────────── Products ─────────────────────────

create table public.products (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops(id) on delete cascade,
  name          text not null check (length(name) between 1 and 120),
  category      text check (length(category) <= 60),
  description   text check (length(description) <= 2000),
  site_price    numeric(12,2) not null default 0 check (site_price >= 0),
  delivery_cost numeric(12,2) not null default 0 check (delivery_cost >= 0),
  markup        numeric(12,2) not null default 0,
  unit_cost     numeric(12,2) generated always as (site_price + delivery_cost) stored,
  price         numeric(12,2) generated always as (site_price + delivery_cost + markup) stored,
  sizes         text[] not null default '{}',
  photos        text[] not null default '{}',
  is_published  boolean not null default true,
  is_archived   boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index products_shop_name_uq on public.products(shop_id, lower(name));
create index products_shop_idx on public.products(shop_id);

-- Trim names (the spreadsheet had "Рубашка " vs "Рубашка" problems)
create function public.products_normalize() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := regexp_replace(btrim(new.name), '\s+', ' ', 'g');
  new.category := nullif(btrim(coalesce(new.category, '')), '');
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.shop_id <> old.shop_id then
    raise exception 'shop_id cannot change';
  end if;
  return new;
end $$;
create trigger products_normalize before insert or update on public.products
  for each row execute function public.products_normalize();

-- ───────────────────────── Orders (from public catalog) ─────────────────────────

create table public.orders (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops(id) on delete cascade,
  number        integer not null,
  customer_name text not null check (length(customer_name) between 1 and 80),
  phone         text not null check (length(phone) between 5 and 30),
  comment       text check (length(comment) <= 500),
  channel       text not null default 'form' check (channel in ('form', 'whatsapp', 'telegram')),
  status        text not null default 'new' check (status in ('new', 'confirmed', 'completed', 'cancelled')),
  total         numeric(12,2) not null default 0,
  created_at    timestamptz not null default now(),
  unique (shop_id, number)
);
create index orders_shop_idx on public.orders(shop_id, created_at desc);

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  shop_id      uuid not null references public.shops(id) on delete cascade,
  product_id   uuid references public.products(id) on delete set null,
  product_name text not null,
  size         text,
  qty          integer not null check (qty between 1 and 100),
  unit_price   numeric(12,2) not null check (unit_price >= 0)
);
create index order_items_order_idx on public.order_items(order_id);

-- ───────────────────────── Purchases & sales ─────────────────────────

create table public.purchases (
  id         uuid primary key default gen_random_uuid(),
  shop_id    uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  date       date not null default current_date,
  qty        integer not null check (qty > 0),
  unit_cost  numeric(12,2) not null check (unit_cost >= 0),   -- snapshot
  unit_price numeric(12,2) not null check (unit_price >= 0),  -- snapshot (store price at that time)
  note       text check (length(note) <= 300),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index purchases_shop_date_idx on public.purchases(shop_id, date desc);
create index purchases_product_idx on public.purchases(product_id);

create table public.sales (
  id         uuid primary key default gen_random_uuid(),
  shop_id    uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  order_id   uuid references public.orders(id) on delete set null,
  date       date not null default current_date,
  qty        integer not null check (qty > 0),
  unit_cost  numeric(12,2) not null check (unit_cost >= 0),   -- snapshot
  unit_price numeric(12,2) not null check (unit_price >= 0),  -- snapshot
  discount   numeric(6,4) not null default 0 check (discount >= 0 and discount <= 1),
  revenue    numeric(12,2) generated always as (round(qty * unit_price * (1 - discount), 2)) stored,
  profit     numeric(12,2) generated always as (round(qty * unit_price * (1 - discount) - qty * unit_cost, 2)) stored,
  note       text check (length(note) <= 300),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index sales_shop_date_idx on public.sales(shop_id, date desc);
create index sales_product_idx on public.sales(product_id);

-- Fill price snapshots from the product when not given; product must belong to the shop
create function public.movement_snapshot() returns trigger
language plpgsql set search_path = '' as $$
declare p record;
begin
  select shop_id, unit_cost, price into p from public.products where id = new.product_id;
  if not found or p.shop_id <> new.shop_id then
    raise exception 'product does not belong to this shop';
  end if;
  if tg_op = 'UPDATE' and new.shop_id <> old.shop_id then
    raise exception 'shop_id cannot change';
  end if;
  new.unit_cost  := coalesce(new.unit_cost, p.unit_cost);
  new.unit_price := coalesce(new.unit_price, p.price);
  return new;
end $$;
create trigger purchases_snapshot before insert or update on public.purchases
  for each row execute function public.movement_snapshot();
create trigger sales_snapshot before insert or update on public.sales
  for each row execute function public.movement_snapshot();

-- ───────────────────────── Reporting views ─────────────────────────

create view public.product_stock with (security_invoker = true) as
select
  p.id as product_id,
  p.shop_id,
  coalesce(b.qty, 0)                                   as bought,
  coalesce(s.qty, 0)                                   as sold,
  coalesce(b.qty, 0) - coalesce(s.qty, 0)              as stock,
  (coalesce(b.qty, 0) - coalesce(s.qty, 0)) * p.unit_cost as stock_cost,
  (coalesce(b.qty, 0) - coalesce(s.qty, 0)) * p.price     as stock_value,
  coalesce(s.revenue, 0)                               as revenue,
  coalesce(s.profit, 0)                                as profit
from public.products p
left join (select product_id, sum(qty) qty from public.purchases group by product_id) b on b.product_id = p.id
left join (select product_id, sum(qty) qty, sum(revenue) revenue, sum(profit) profit
           from public.sales group by product_id) s on s.product_id = p.id;

create view public.product_monthly with (security_invoker = true) as
select shop_id, month, product_id,
       sum(bought) as bought, sum(sold) as sold,
       sum(purchase_cost) as purchase_cost, sum(revenue) as revenue,
       sum(cogs) as cogs, sum(profit) as profit
from (
  select shop_id, date_trunc('month', date)::date as month, product_id,
         qty as bought, 0 as sold, qty * unit_cost as purchase_cost,
         0::numeric as revenue, 0::numeric as cogs, 0::numeric as profit
  from public.purchases
  union all
  select shop_id, date_trunc('month', date)::date, product_id,
         0, qty, 0, revenue, qty * unit_cost, profit
  from public.sales
) x
group by shop_id, month, product_id;

-- Stock value at end of month = running total of (purchases − cost of goods sold)
create view public.monthly_summary with (security_invoker = true) as
select shop_id, month,
       sum(bought) as bought, sum(sold) as sold,
       sum(purchase_cost) as purchase_cost, sum(revenue) as revenue,
       sum(cogs) as cogs, sum(profit) as profit,
       sum(sum(purchase_cost) - sum(cogs)) over (partition by shop_id order by month) as stock_cost_end
from public.product_monthly
group by shop_id, month;

-- ───────────────────────── Row-level security ─────────────────────────

alter table public.shops           enable row level security;
alter table public.shop_members    enable row level security;
alter table public.platform_admins enable row level security;
alter table public.products        enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.purchases       enable row level security;
alter table public.sales           enable row level security;

-- Members see their shop even when it is switched off (to show the notice)
create policy shops_select on public.shops for select to authenticated
  using (exists (select 1 from public.shop_members m where m.shop_id = shops.id and m.user_id = auth.uid())
         or public.is_platform_admin());
create policy shops_update on public.shops for update to authenticated
  using (public.is_owner(id)) with check (public.is_owner(id));

create policy members_select on public.shop_members for select to authenticated
  using (user_id = auth.uid() or public.is_member(shop_id));
create policy members_delete on public.shop_members for delete to authenticated
  using (public.is_owner(shop_id) and user_id <> auth.uid());

create policy admins_select on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

create policy products_select on public.products for select to authenticated using (public.is_member(shop_id));
create policy products_insert on public.products for insert to authenticated with check (public.is_owner(shop_id));
create policy products_update on public.products for update to authenticated
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));
create policy products_delete on public.products for delete to authenticated using (public.is_owner(shop_id));

create policy purchases_select on public.purchases for select to authenticated using (public.is_member(shop_id));
create policy purchases_insert on public.purchases for insert to authenticated with check (public.is_member(shop_id));
create policy purchases_update on public.purchases for update to authenticated
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));
create policy purchases_delete on public.purchases for delete to authenticated using (public.is_owner(shop_id));

create policy sales_select on public.sales for select to authenticated using (public.is_member(shop_id));
create policy sales_insert on public.sales for insert to authenticated with check (public.is_member(shop_id));
create policy sales_update on public.sales for update to authenticated
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));
create policy sales_delete on public.sales for delete to authenticated using (public.is_owner(shop_id));

create policy orders_select on public.orders for select to authenticated using (public.is_member(shop_id));
create policy orders_update on public.orders for update to authenticated
  using (public.is_member(shop_id)) with check (public.is_member(shop_id));
create policy orders_delete on public.orders for delete to authenticated using (public.is_owner(shop_id));

create policy order_items_select on public.order_items for select to authenticated using (public.is_member(shop_id));

-- Explicit grants (anon gets nothing on tables; the public catalog goes through functions)
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on public.products, public.purchases, public.sales to authenticated;
grant select, update on public.shops, public.orders to authenticated;
grant select, delete on public.shop_members, public.orders to authenticated;
grant select on public.order_items, public.platform_admins to authenticated;
grant select on public.product_stock, public.product_monthly, public.monthly_summary to authenticated;

-- ───────────────────────── RPCs ─────────────────────────

-- Create a shop; caller becomes owner
create function public.create_shop(p_slug text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_slug text := lower(btrim(p_slug));
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if v_slug in ('app', 'admin', 'login', 'register', 'api', 'auth', 'about', 'pricing',
                'help', 'support', 'static', 'archa', 'www', 'reset-password') then
    raise exception 'slug_reserved';
  end if;
  if (select count(*) from public.shop_members where user_id = auth.uid() and role = 'owner') >= 5 then
    raise exception 'shop_limit';
  end if;
  if exists (select 1 from public.shops where slug = v_slug) then
    raise exception 'slug_taken';
  end if;
  insert into public.shops (slug, name) values (v_slug, btrim(p_name)) returning id into v_id;
  insert into public.shop_members (shop_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end $$;

-- Add an existing Archa user to a shop by email
create function public.add_member(p_shop uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;
  if p_role not in ('owner', 'staff') then raise exception 'bad role'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then raise exception 'user_not_found'; end if;
  insert into public.shop_members (shop_id, user_id, role) values (p_shop, v_user, p_role)
  on conflict (shop_id, user_id) do update set role = excluded.role;
end $$;

create function public.list_members(p_shop uuid)
returns table (user_id uuid, email text, role text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from public.shop_members m join auth.users u on u.id = m.user_id
  where m.shop_id = p_shop and public.is_member(p_shop)
  order by m.role, u.email
$$;

-- Public catalog: no stock counts, only in_stock
create function public.get_catalog(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object('name', s.name, 'slug', s.slug, 'description', s.description,
                               'whatsapp', s.whatsapp, 'telegram', s.telegram, 'currency', s.currency),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.name, 'category', p.category, 'description', p.description,
               'price', p.price, 'sizes', p.sizes, 'photos', p.photos, 'in_stock', st.stock > 0)
             order by (st.stock > 0) desc, p.category nulls last, p.name)
      from public.products p
      join public.product_stock st on st.product_id = p.id
      where p.shop_id = s.id and p.is_published and not p.is_archived
    ), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.is_active
$$;

-- Customer places an order from the catalog
create function public.place_order(p_slug text, p_name text, p_phone text, p_comment text,
                                   p_channel text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_order uuid;
  v_number integer;
  v_total numeric := 0;
  v_item jsonb;
  v_prod record;
  v_qty integer;
  v_size text;
begin
  select * into v_shop from public.shops where slug = lower(p_slug) and is_active;
  if not found then raise exception 'shop_not_found'; end if;
  if p_channel not in ('form', 'whatsapp', 'telegram') then raise exception 'bad channel'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'bad items';
  end if;
  if length(btrim(coalesce(p_name, ''))) = 0 or length(btrim(coalesce(p_phone, ''))) < 5 then
    raise exception 'name_phone_required';
  end if;

  -- serialize numbering per shop
  perform pg_advisory_xact_lock(hashtext(v_shop.id::text));
  select coalesce(max(number), 0) + 1 into v_number from public.orders where shop_id = v_shop.id;

  insert into public.orders (shop_id, number, customer_name, phone, comment, channel)
  values (v_shop.id, v_number, left(btrim(p_name), 80), left(btrim(p_phone), 30),
          nullif(left(btrim(coalesce(p_comment, '')), 500), ''), p_channel)
  returning id into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := least(greatest(coalesce((v_item->>'qty')::int, 1), 1), 100);
    v_size := nullif(btrim(coalesce(v_item->>'size', '')), '');
    select p.id, p.name, p.price, p.sizes, st.stock into v_prod
    from public.products p join public.product_stock st on st.product_id = p.id
    where p.id = (v_item->>'product_id')::uuid and p.shop_id = v_shop.id
      and p.is_published and not p.is_archived;
    if not found then raise exception 'product_unavailable'; end if;
    if v_prod.stock <= 0 then raise exception 'out_of_stock:%', v_prod.name; end if;
    if v_size is not null and cardinality(v_prod.sizes) > 0 and not (v_size = any (v_prod.sizes)) then
      raise exception 'bad size';
    end if;
    insert into public.order_items (order_id, shop_id, product_id, product_name, size, qty, unit_price)
    values (v_order, v_shop.id, v_prod.id, v_prod.name, v_size, v_qty, v_prod.price);
    v_total := v_total + v_qty * v_prod.price;
  end loop;

  update public.orders set total = v_total where id = v_order;
  return jsonb_build_object('number', v_number, 'total', v_total);
end $$;

-- Turn a confirmed order into sales rows (price = the price the customer saw)
create function public.complete_order(p_order uuid, p_date date default current_date) returns void
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or not public.is_member(v_o.shop_id) then raise exception 'forbidden'; end if;
  if v_o.status in ('completed', 'cancelled') then raise exception 'order_closed'; end if;
  if exists (select 1 from public.order_items where order_id = p_order and product_id is null) then
    raise exception 'product_deleted';
  end if;
  insert into public.sales (shop_id, product_id, order_id, date, qty, unit_cost, unit_price, note, created_by)
  select oi.shop_id, oi.product_id, p_order, p_date, oi.qty, p.unit_cost, oi.unit_price,
         'Заказ #' || v_o.number || coalesce(' (' || oi.size || ')', ''), auth.uid()
  from public.order_items oi join public.products p on p.id = oi.product_id
  where oi.order_id = p_order;
  update public.orders set status = 'completed' where id = p_order;
end $$;

-- Bulk import (owner only, one transaction). Products are matched by name, case-insensitive.
-- p_products: [{name, site_price, delivery_cost, markup}]
-- p_purchases / p_sales: [{name, date, qty, unit_cost, unit_price, discount}]
create function public.import_data(p_shop uuid, p_products jsonb, p_purchases jsonb, p_sales jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_pid uuid; n_prod int := 0; n_pur int := 0; n_sal int := 0;
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;

  for r in select * from jsonb_array_elements(coalesce(p_products, '[]')) loop
    insert into public.products (shop_id, name, site_price, delivery_cost, markup)
    values (p_shop, r->>'name', coalesce((r->>'site_price')::numeric, 0),
            coalesce((r->>'delivery_cost')::numeric, 0), coalesce((r->>'markup')::numeric, 0))
    on conflict (shop_id, lower(name)) do update
      set site_price = excluded.site_price, delivery_cost = excluded.delivery_cost, markup = excluded.markup;
    n_prod := n_prod + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_purchases, '[]')) loop
    v_pid := public.import_product_id(p_shop, r->>'name');
    insert into public.purchases (shop_id, product_id, date, qty, unit_cost, unit_price)
    values (p_shop, v_pid, (r->>'date')::date, (r->>'qty')::int,
            (r->>'unit_cost')::numeric, (r->>'unit_price')::numeric);
    n_pur := n_pur + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_sales, '[]')) loop
    v_pid := public.import_product_id(p_shop, r->>'name');
    insert into public.sales (shop_id, product_id, date, qty, unit_cost, unit_price, discount)
    values (p_shop, v_pid, (r->>'date')::date, (r->>'qty')::int,
            (r->>'unit_cost')::numeric, (r->>'unit_price')::numeric,
            coalesce((r->>'discount')::numeric, 0));
    n_sal := n_sal + 1;
  end loop;

  return jsonb_build_object('products', n_prod, 'purchases', n_pur, 'sales', n_sal);
end $$;

create function public.import_product_id(p_shop uuid, p_name text) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid; v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select id into v_id from public.products where shop_id = p_shop and lower(name) = lower(v_name);
  if v_id is null then
    if v_name = '' then raise exception 'empty product name'; end if;
    insert into public.products (shop_id, name) values (p_shop, v_name) returning id into v_id;
  end if;
  return v_id;
end $$;

-- Platform admin
create function public.admin_list_shops()
returns table (id uuid, slug text, name text, is_active boolean, created_at timestamptz,
               owner_email text, products bigint, sales bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.is_active, s.created_at,
         (select u.email::text from public.shop_members m join auth.users u on u.id = m.user_id
          where m.shop_id = s.id and m.role = 'owner' order by m.created_at limit 1),
         (select count(*) from public.products p where p.shop_id = s.id),
         (select count(*) from public.sales x where x.shop_id = s.id)
  from public.shops s
  where public.is_platform_admin()
  order by s.created_at desc
$$;

create function public.admin_set_shop_active(p_shop uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'forbidden'; end if;
  update public.shops set is_active = p_active where id = p_shop;
end $$;

-- Function permissions
revoke execute on all functions in schema public from public, anon;
grant execute on function public.get_catalog(text), public.place_order(text, text, text, text, text, jsonb)
  to anon, authenticated;
grant execute on function
  public.shop_role(uuid), public.is_member(uuid), public.is_owner(uuid), public.is_platform_admin(),
  public.create_shop(text, text), public.add_member(uuid, text, text), public.list_members(uuid),
  public.complete_order(uuid, date), public.import_data(uuid, jsonb, jsonb, jsonb),
  public.admin_list_shops(), public.admin_set_shop_active(uuid, boolean)
  to authenticated;
revoke execute on function public.import_product_id(uuid, text) from authenticated;

-- ───────────────────────── Product photos (Storage) ─────────────────────────
-- Path: {shop_id}/{file}. Public read; only shop owners write.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create function public.owns_photo_path(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return public.is_owner(split_part(p_name, '/', 1)::uuid);
exception when others then
  return false;
end $$;
grant execute on function public.owns_photo_path(text) to authenticated;

create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos' and public.owns_photo_path(name));
create policy photos_update on storage.objects for update to authenticated
  using (bucket_id = 'product-photos' and public.owns_photo_path(name));
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-photos' and public.owns_photo_path(name));
