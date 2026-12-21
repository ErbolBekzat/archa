-- Phase 1: shop profile, colour × size variants, collections, promotions.
-- Additive only: the code on main keeps working until the phase-1 branch is merged.

-- ───────────────────────── Shop profile ─────────────────────────

alter table public.shops
  add schedule jsonb not null default '[]' check (jsonb_typeof(schedule) = 'array'),
  add gallery  text[] not null default '{}',
  add verified boolean not null default false,
  add timezone text not null default 'Asia/Bishkek';

-- schedule: [] or 7 entries Monday-first, each '' (closed) or 'HH:MM-HH:MM'
-- (a close time earlier than the open time means after midnight).
create function public.shops_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.verified is distinct from old.verified and not public.is_platform_admin() then
    raise exception 'forbidden';
  end if;
  if new.timezone is distinct from old.timezone
     and not exists (select from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'bad timezone';
  end if;
  if jsonb_array_length(new.schedule) not in (0, 7) or exists (
       select from jsonb_array_elements(new.schedule) e
       where jsonb_typeof(e) <> 'string'
          or (e #>> '{}') !~ '^$|^([01][0-9]|2[0-3]):[0-5][0-9]-([01][0-9]|2[0-3]):[0-5][0-9]$') then
    raise exception 'bad schedule';
  end if;
  if cardinality(new.gallery) > 12 then raise exception 'bad gallery'; end if;
  return new;
end $$;
create trigger shops_guard before update on public.shops
  for each row execute function public.shops_guard();

create function public.admin_set_shop_verified(p_shop uuid, p_verified boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'forbidden'; end if;
  update public.shops set verified = p_verified where id = p_shop;
end $$;

-- ───────────────────────── Colour × size variants ─────────────────────────
-- Owners edit colors and size_options. The existing `sizes` column stays the
-- variant key used by stock, the till, orders and the catalog:
-- 'Красный · 40' when both are set, otherwise just the colour or the size.

alter table public.products
  add colors       text[] not null default '{}',
  add size_options text[] not null default '{}',
  add brand        text check (length(brand) <= 60),
  add specs        jsonb not null default '{}' check (jsonb_typeof(specs) = 'object');

update public.products set size_options = sizes where cardinality(sizes) > 0;

create function public.products_variants() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Writers that only know `sizes` (the app before colours) keep working
  if cardinality(new.colors) = 0 and (
       (tg_op = 'INSERT' and cardinality(new.size_options) = 0)
    or (tg_op = 'UPDATE' and new.sizes is distinct from old.sizes
        and new.size_options is not distinct from old.size_options)) then
    new.size_options := new.sizes;
  end if;
  if exists (select from unnest(new.colors || new.size_options) v
             where v is null or btrim(v) = '' or length(v) > 30 or v like '%·%') then
    raise exception 'bad size';
  end if;
  new.sizes := case
    when cardinality(new.colors) = 0 then new.size_options
    when cardinality(new.size_options) = 0 then new.colors
    else array(select c.v || ' · ' || s.v
               from unnest(new.colors) with ordinality c(v, i)
               cross join unnest(new.size_options) with ordinality s(v, j)
               order by c.i, s.j)
  end;
  return new;
end $$;
create trigger products_variants before insert or update on public.products
  for each row execute function public.products_variants();

-- The stock guard must also run when only colours or size options change
drop trigger valid_sizes on public.products;
create trigger valid_sizes after insert or update of sizes, allocation, colors, size_options on public.products
  for each row execute function public.guard_balance();

-- ───────────────────────── Collections ─────────────────────────

create table public.collections (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references public.shops(id) on delete cascade,
  name         text not null check (length(btrim(name)) between 1 and 60),
  sort_rank    integer not null default 0,
  is_published boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (id, shop_id)
);
create index collections_shop_idx on public.collections(shop_id, sort_rank);

create table public.collection_items (
  collection_id uuid not null,
  product_id    uuid not null references public.products(id) on delete cascade,
  shop_id       uuid not null references public.shops(id) on delete cascade,
  position      integer not null default 0,
  primary key (collection_id, product_id),
  foreign key (collection_id, shop_id) references public.collections(id, shop_id) on delete cascade
);
create index collection_items_product_idx on public.collection_items(product_id);

-- ───────────────────────── Promotions ─────────────────────────

create table public.promotions (
  id              uuid primary key default gen_random_uuid(),
  shop_id         uuid not null references public.shops(id) on delete cascade,
  name            text not null check (length(btrim(name)) between 1 and 80),
  description     text not null default '' check (length(description) <= 300),
  image           text not null default '' check (length(image) <= 500),
  fullscreen      boolean not null default false,
  enabled         boolean not null default true,
  starts_at       timestamptz,
  ends_at         timestamptz,
  channel         text not null default 'both' check (channel in ('online', 'pos', 'both')),
  kind            text not null check (kind in ('percent', 'fixed', 'bundle', 'second', 'gift', 'minimum')),
  value           numeric(12,2) not null default 0,
  buy             integer not null default 0,
  free            integer not null default 0,
  minimum         numeric(12,2) not null default 0 check (minimum >= 0),
  gift_product_id uuid references public.products(id) on delete restrict,
  gift_size       text,
  scope           text not null default 'all' check (scope in ('all', 'products', 'category', 'collection')),
  targets         text[] not null default '{}',
  usage_limit     integer not null default 0 check (usage_limit >= 0),
  sort_rank       integer not null default 0,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  check (starts_at is null or ends_at is null or starts_at <= ends_at),
  check (kind <> 'bundle' or (buy between 1 and 20 and free between 1 and 20)),
  check (kind <> 'gift' or gift_product_id is not null),
  check (kind in ('bundle', 'gift') or (value > 0 and (kind = 'fixed' or value <= 100))),
  check (kind <> 'minimum' or minimum > 0),
  check (scope = 'all' or cardinality(targets) > 0)
);
create index promotions_shop_idx on public.promotions(shop_id, sort_rank);

-- Gift product must belong to the shop and the gift variant must exist
create function public.promotions_guard() returns trigger
language plpgsql set search_path = '' as $$
declare p public.products;
begin
  if new.kind = 'gift' then
    select * into p from public.products where id = new.gift_product_id;
    if not found or p.shop_id <> new.shop_id then raise exception 'forbidden'; end if;
    if (cardinality(p.sizes) > 0) <> (new.gift_size is not null)
       or (new.gift_size is not null and not new.gift_size = any (p.sizes)) then
      raise exception 'bad size';
    end if;
  else
    new.gift_product_id := null;
    new.gift_size := null;
  end if;
  if tg_op = 'UPDATE' and new.shop_id <> old.shop_id then raise exception 'shop_id cannot change'; end if;
  return new;
end $$;
create trigger promotions_guard before insert or update on public.promotions
  for each row execute function public.promotions_guard();

-- Sale and order lines remember the promotion that priced them
alter table public.sales add promo_id uuid references public.promotions(id) on delete set null;
create index sales_promo_idx on public.sales(promo_id) where promo_id is not null;
alter table public.order_items
  add promo_id uuid references public.promotions(id) on delete set null,
  add discount numeric(6,4) not null default 0 check (discount >= 0 and discount <= 1);

-- One use = one receipt or one open order
create view public.promotion_usage with (security_invoker = true) as
select promo_id, count(*) as uses
from (
  select promo_id, coalesce(ticket, id)::text as receipt from public.sales where promo_id is not null
  union
  select i.promo_id, i.order_id::text
  from public.order_items i join public.orders o on o.id = i.order_id
  where i.promo_id is not null and o.status not in ('completed', 'cancelled')
) x
group by promo_id;

-- Results per promotion from completed sales. Savings = list price − amount paid.
create view public.promotion_stats with (security_invoker = true) as
select p.id as promo_id, p.shop_id,
       count(distinct coalesce(s.ticket, s.id)) as receipts,
       coalesce(sum(s.qty), 0) as units,
       coalesce(sum(s.qty * s.unit_price - s.revenue), 0) as savings,
       coalesce(sum(s.revenue), 0) as revenue,
       coalesce(sum(s.profit), 0) as profit,
       coalesce(sum(s.qty * s.unit_cost) filter (where s.discount = 1), 0) as gift_cost
from public.promotions p
left join public.sales s on s.promo_id = p.id
group by p.id, p.shop_id;

-- Promotion is usable now (dates, switch, channel, usage limit)
create function public.promo_live(p public.promotions, p_channel text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p.enabled
     and (p.starts_at is null or p.starts_at <= now())
     and (p.ends_at is null or p.ends_at >= now())
     and (p.channel = 'both' or p.channel = p_channel)
     and (p.usage_limit = 0 or coalesce((select uses from public.promotion_usage where promo_id = p.id), 0) < p.usage_limit)
$$;

-- ───────────────────────── Row-level security ─────────────────────────

alter table public.collections      enable row level security;
alter table public.collection_items enable row level security;
alter table public.promotions       enable row level security;

create policy collections_select on public.collections for select to authenticated using (public.is_member(shop_id));
create policy collections_write on public.collections for all to authenticated
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));

create policy collection_items_select on public.collection_items for select to authenticated using (public.is_member(shop_id));
create policy collection_items_write on public.collection_items for all to authenticated
  using (public.is_owner(shop_id))
  with check (public.is_owner(shop_id) and exists (
    select from public.products p where p.id = collection_items.product_id and p.shop_id = collection_items.shop_id));

create policy promotions_select on public.promotions for select to authenticated using (public.is_member(shop_id));
create policy promotions_write on public.promotions for all to authenticated
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));

revoke all on public.collections, public.collection_items, public.promotions from anon;
grant select, insert, update, delete on public.collections, public.collection_items, public.promotions to authenticated;
grant select on public.promotion_usage, public.promotion_stats to authenticated;

-- ───────────────────────── Catalog payload ─────────────────────────

create or replace function public.get_catalog(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'name', s.name, 'slug', s.slug, 'description', s.description,
      'whatsapp', s.whatsapp, 'telegram', s.telegram, 'currency', s.currency, 'brand', s.brand,
      'schedule', s.schedule, 'gallery', s.gallery, 'verified', s.verified, 'timezone', s.timezone),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.name, 'category', p.category, 'description', p.description,
               'price', p.price, 'sizes', p.sizes, 'colors', p.colors, 'size_options', p.size_options,
               'brand', p.brand, 'specs', p.specs, 'photos', p.photos, 'featured', p.featured,
               'available_sizes', array(select key from jsonb_each_text(st.variants) where value::bigint > 0),
               'in_stock', st.available > 0 and (cardinality(p.sizes) = 0
                           or exists (select from jsonb_each_text(st.variants) where value::bigint > 0)))
             order by (st.available > 0 and (cardinality(p.sizes) = 0
                       or exists (select from jsonb_each_text(st.variants) where value::bigint > 0))) desc,
                      p.featured desc, p.sort_rank, p.category nulls last, p.name)
      from public.products p
      join public.product_stock st on st.product_id = p.id
      where p.shop_id = s.id and p.is_published and not p.is_archived
    ), '[]'::jsonb),
    'collections', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'name', c.name,
               'products', array(select i.product_id from public.collection_items i
                                 join public.products p on p.id = i.product_id
                                 where i.collection_id = c.id and p.is_published and not p.is_archived
                                 order by i.position, p.name))
             order by c.sort_rank, c.created_at)
      from public.collections c where c.shop_id = s.id and c.is_published
    ), '[]'::jsonb),
    'promotions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', pr.id, 'name', pr.name, 'description', pr.description, 'image', pr.image,
               'fullscreen', pr.fullscreen, 'kind', pr.kind, 'value', pr.value, 'buy', pr.buy,
               'free', pr.free, 'minimum', pr.minimum, 'scope', pr.scope, 'targets', pr.targets,
               'ends_at', pr.ends_at, 'gift_product_id', pr.gift_product_id, 'gift_size', pr.gift_size,
               'gift_name', g.name, 'gift_photo', g.photos[1], 'gift_price', g.price)
             order by pr.sort_rank, pr.created_at)
      from public.promotions pr
      left join public.products g on g.id = pr.gift_product_id
      where pr.shop_id = s.id and public.promo_live(pr, 'online')
    ), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.is_active
$$;

-- ───────────────────────── Orders priced by the server ─────────────────────────
-- Called only by the app server (service role) after it priced the cart with
-- the promotion engine. Re-checks stock, shop ownership and promotion usage.
-- p_rows: [{product_id, size, qty, unit_price, discount, promo_id}]

create function public.place_order_priced(p_slug text, p_name text, p_phone text, p_comment text,
                                          p_channel text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_shop public.shops;
  v_order uuid;
  v_number integer;
  v_total numeric := 0;
  r jsonb;
  v_prod record;
  v_qty integer;
  v_size text;
  v_disc numeric;
  v_promo uuid;
  v_price numeric;
  v_promos uuid[] := '{}';
  pr public.promotions;
begin
  select * into v_shop from public.shops where slug = lower(p_slug) and is_active;
  if not found then raise exception 'shop_not_found'; end if;
  if p_channel not in ('form', 'whatsapp', 'telegram') then raise exception 'bad channel'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 100 then
    raise exception 'bad items';
  end if;
  if length(btrim(coalesce(p_name, ''))) = 0 or length(btrim(coalesce(p_phone, ''))) < 5 then
    raise exception 'name_phone_required';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_shop.id::text));

  -- Promotions must belong to the shop and still be live (usage limit included)
  select coalesce(array_agg(distinct (x->>'promo_id')::uuid), '{}') into v_promos
  from jsonb_array_elements(p_rows) x where x->>'promo_id' is not null;
  for pr in select * from public.promotions where id = any (v_promos) loop
    if pr.shop_id <> v_shop.id or not public.promo_live(pr, 'online') then raise exception 'changed'; end if;
  end loop;
  if (select count(*) from public.promotions where id = any (v_promos)) <> cardinality(v_promos) then
    raise exception 'changed';
  end if;

  select coalesce(max(number), 0) + 1 into v_number from public.orders where shop_id = v_shop.id;
  insert into public.orders (shop_id, number, customer_name, phone, comment, channel)
  values (v_shop.id, v_number, left(btrim(p_name), 80), left(btrim(p_phone), 30),
          nullif(left(btrim(coalesce(p_comment, '')), 500), ''), p_channel)
  returning id into v_order;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_qty := (r->>'qty')::int;
    if v_qty is null or v_qty not between 1 and 100 then raise exception 'bad quantity'; end if;
    v_size := nullif(btrim(coalesce(r->>'size', '')), '');
    v_disc := coalesce((r->>'discount')::numeric, 0);
    v_price := (r->>'unit_price')::numeric;
    v_promo := (r->>'promo_id')::uuid;
    if v_disc < 0 or v_disc > 1 or (v_disc > 0 and v_promo is null) then raise exception 'changed'; end if;
    -- Gift items may be unpublished products; everything else must be on the catalog
    select p.id, p.name, p.price, p.sizes, p.is_published, st.available, st.variants into v_prod
    from public.products p join public.product_stock st on st.product_id = p.id
    where p.id = (r->>'product_id')::uuid and p.shop_id = v_shop.id and not p.is_archived
      and (p.is_published or (v_disc = 1 and exists (
            select from public.promotions g where g.id = v_promo and g.gift_product_id = p.id)));
    if not found then raise exception 'product_unavailable'; end if;
    if v_price is distinct from v_prod.price then raise exception 'changed'; end if;
    if (cardinality(v_prod.sizes) > 0) <> (v_size is not null)
       or (v_size is not null and not v_size = any (v_prod.sizes)) then raise exception 'bad size'; end if;
    if v_qty > v_prod.available
       or (v_size is not null and coalesce((v_prod.variants->>v_size)::bigint, 0) < v_qty) then
      raise exception 'out_of_stock:%', v_prod.name;
    end if;
    insert into public.order_items (order_id, shop_id, product_id, product_name, size, qty, unit_price, discount, promo_id)
    values (v_order, v_shop.id, v_prod.id, v_prod.name, v_size, v_qty, v_prod.price, v_disc, v_promo);
    v_total := v_total + round(v_qty * v_prod.price * (1 - v_disc), 2);
  end loop;

  update public.orders set total = v_total where id = v_order;
  return jsonb_build_object('number', v_number, 'total', v_total);
end $$;

-- Completing an order keeps each line's discount and promotion
create or replace function public.complete_order(p_order uuid, p_date date default current_date) returns void
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or not public.is_member(v_o.shop_id) then raise exception 'forbidden'; end if;
  if v_o.status in ('completed', 'cancelled') then raise exception 'order_closed'; end if;
  if exists (select 1 from public.order_items where order_id = p_order and product_id is null) then
    raise exception 'product_deleted';
  end if;
  update public.orders set status = 'completed' where id = p_order;
  insert into public.sales (shop_id, product_id, order_id, ticket, size, date, qty, unit_cost, unit_price,
                            discount, promo_id, note, created_by)
  select oi.shop_id, oi.product_id, p_order, p_order, oi.size, p_date, oi.qty, p.unit_cost, oi.unit_price,
         oi.discount, oi.promo_id, 'Заказ #' || v_o.number || coalesce(' (' || oi.size || ')', ''), auth.uid()
  from public.order_items oi join public.products p on p.id = oi.product_id
  where oi.order_id = p_order;
end $$;

-- ───────────────────────── Function permissions ─────────────────────────

revoke execute on function public.shops_guard(), public.products_variants(), public.promotions_guard()
  from public, anon, authenticated;
revoke execute on function public.promo_live(public.promotions, text) from public, anon, authenticated;
revoke execute on function public.place_order_priced(text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.place_order_priced(text, text, text, text, text, jsonb) to service_role;
revoke execute on function public.admin_set_shop_verified(uuid, boolean) from public, anon;
grant execute on function public.admin_set_shop_verified(uuid, boolean) to authenticated;
