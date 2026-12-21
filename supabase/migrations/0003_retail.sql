begin;
alter table public.shops add brand jsonb not null default '{}';
alter table public.products
 add barcode text, add threshold integer not null default 3 check(threshold>=0),
 add featured boolean not null default false, add sort_rank integer not null default 0,
 add allocation jsonb not null default '{}';
create unique index shop_barcode on public.products(shop_id, barcode) where barcode <> '';
alter table public.sales add size text, add ticket uuid, add payment text;
alter table public.purchases add size text;
alter table public.orders drop constraint orders_status_check,
 add check(status in ('new','confirmed','ready','delivery','completed','cancelled')),
 add timeline jsonb not null default '{}';
create index reserved_items on public.order_items(product_id,size);
create function public.track_status() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and old.status in ('completed','cancelled') and new.status<>old.status then
   raise exception 'order_closed';
 end if;
 if tg_op='INSERT' or new.status<>old.status then
   new.timeline := coalesce(old.timeline,'{}') || jsonb_build_object(new.status,now());
 end if;
 return new;
end $$;
create trigger status_history before insert or update on public.orders for each row execute function public.track_status();

-- Corrections are separate from sales and purchasing costs.
create table public.adjustments (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.products(id) on delete restrict,
 shop_id uuid not null references public.shops(id) on delete cascade,
 size text, delta integer not null check(delta<>0),
 reason text not null check(length(trim(reason)) between 1 and 160),
 created_at timestamptz not null default now(), created_by uuid default auth.uid() references auth.users(id) on delete set null
);
create index adjustments_product on public.adjustments(product_id);
alter table public.adjustments enable row level security;
revoke all on public.adjustments from anon, authenticated;
grant select,insert on public.adjustments to authenticated;
create policy read_adjustments on public.adjustments for select to authenticated using(public.is_member(shop_id));
create policy write_adjustments on public.adjustments for insert to authenticated with check(
 public.is_owner(shop_id) and created_by=auth.uid() and exists(
 select from public.products p where p.id=adjustments.product_id and p.shop_id=adjustments.shop_id));

-- Combine physical movements and open reservations. NULL size represents old or unsized inventory.
create view public.size_balance with (security_invoker=true) as
select product_id,size,sum(delta) as physical,sum(held) as reserved
from (
 select product_id,size,qty as delta,0 as held from public.purchases
 union all select product_id,size,delta,0 from public.adjustments
 union all select product_id,size,-qty,0 from public.sales
 union all select i.product_id,i.size,0,i.qty from public.order_items i join public.orders o on o.id=i.order_id
 where o.status not in ('completed','cancelled')
) movements group by product_id,size;
grant select on public.size_balance to authenticated;

create or replace view public.product_stock with (security_invoker = true) as
select
  p.id as product_id,
  p.shop_id,
  coalesce(b.qty, 0)                                   as bought,
  coalesce(s.qty, 0)                                   as sold,
  coalesce(b.qty, 0) - coalesce(s.qty, 0) + coalesce(a.qty,0)              as stock,
  (coalesce(b.qty, 0) - coalesce(s.qty, 0) + coalesce(a.qty,0)) * p.unit_cost as stock_cost,
  (coalesce(b.qty, 0) - coalesce(s.qty, 0) + coalesce(a.qty,0)) * p.price     as stock_value,
  coalesce(s.revenue, 0)                               as revenue,
  coalesce(s.profit, 0)                                as profit,
  coalesce((select physical from public.size_balance where product_id=p.id and size is null),0) as unassigned,
  coalesce(b.qty,0)-coalesce(s.qty,0)+coalesce(a.qty,0)-coalesce((select sum(reserved) from public.size_balance where product_id=p.id),0) as available,
  coalesce((select jsonb_object_agg(k,coalesce((p.allocation->>k)::bigint,0)+coalesce(x.physical-x.reserved,0))
    from unnest(p.sizes) k left join public.size_balance x on x.product_id=p.id and x.size=k),'{}') as variants
from public.products p
left join (select product_id,sum(delta) qty from public.adjustments group by product_id) a on a.product_id=p.id
left join (select product_id, sum(qty) qty from public.purchases group by product_id) b on b.product_id = p.id
left join (select product_id, sum(qty) qty, sum(revenue) revenue, sum(profit) profit
           from public.sales group by product_id) s on s.product_id = p.id;

-- Serialize all stock reductions with catalog orders. AFTER triggers see every line of a multi-row insert.
create function public.guard_balance() returns trigger language plpgsql security definer set search_path='' as $$
declare pid uuid; sid uuid; p public.products; st public.product_stock; chosen text;
begin
 if tg_table_name='products' then
   pid:=new.id; sid:=new.shop_id;
 elsif tg_op='DELETE' then
   pid:=old.product_id; sid:=old.shop_id;
 else
   pid:=new.product_id; sid:=new.shop_id; chosen:=new.size;
   if tg_op='UPDATE' and (pid<>old.product_id or chosen is distinct from old.size) then raise exception 'immutable variant'; end if;
 end if;
 perform pg_advisory_xact_lock(hashtext(sid::text));
 select * into p from public.products where id=pid;
 if not found then return null; end if;
 select * into st from public.product_stock where product_id=pid;
 if tg_table_name='products' then
   if exists(select from unnest(p.sizes) k where k is null or btrim(k)='') or
      cardinality(p.sizes)<>(select count(distinct k) from unnest(p.sizes) k) or
      exists(select from jsonb_each_text(p.allocation) where not key=any(p.sizes) or value is null or value !~ '^[0-9]+$') or
      exists(select from public.size_balance where product_id=pid and size is not null and not size=any(p.sizes) and (physical<>0 or reserved<>0))
   then raise exception 'bad size'; end if;
 elsif tg_op='INSERT' and ((cardinality(p.sizes)>0 and chosen is null) or (chosen is not null and not chosen=any(p.sizes))) then
   raise exception 'bad size';
 end if;
 if tg_table_name='purchases' and tg_op='INSERT' then return null; end if;
 if st.available<0 or exists(select from jsonb_each_text(st.variants) where value::bigint<0)
    or coalesce((select sum(value::bigint) from jsonb_each_text(p.allocation)),0)>greatest(st.unassigned,0)
 then raise exception 'out_of_stock:%',p.name; end if;
 return null;
end $$;
create trigger valid_sizes after insert or update of sizes,allocation on public.products for each row execute function public.guard_balance();
create trigger valid_adjustment after insert on public.adjustments for each row execute function public.guard_balance();
create trigger valid_sales after insert or update on public.sales for each row execute function public.guard_balance();
create trigger valid_purchases after insert or update or delete on public.purchases for each row execute function public.guard_balance();

-- Public catalog: no stock counts, only in_stock
create or replace function public.get_catalog(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shop', jsonb_build_object('name', s.name, 'slug', s.slug, 'description', s.description,
                               'whatsapp', s.whatsapp, 'telegram', s.telegram, 'currency', s.currency, 'brand', s.brand),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.name, 'category', p.category, 'description', p.description,
               'price', p.price, 'sizes', p.sizes, 'photos', p.photos, 'featured', p.featured,
               'available_sizes', array(select key from jsonb_each_text(st.variants) where value::bigint>0), 'in_stock', st.available > 0 and (cardinality(p.sizes)=0 or exists(select from jsonb_each_text(st.variants) where value::bigint>0)))
             order by (st.available > 0 and (cardinality(p.sizes)=0 or exists(select from jsonb_each_text(st.variants) where value::bigint>0))) desc, p.featured desc, p.sort_rank, p.category nulls last, p.name)
      from public.products p
      join public.product_stock st on st.product_id = p.id
      where p.shop_id = s.id and p.is_published and not p.is_archived
    ), '[]'::jsonb))
  from public.shops s
  where s.slug = lower(p_slug) and s.is_active
$$;

-- Customer places an order from the catalog
create or replace function public.place_order(p_slug text, p_name text, p_phone text, p_comment text,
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
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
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
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty not between 1 and 100 then raise exception 'bad quantity'; end if;
    v_size := nullif(btrim(coalesce(v_item->>'size', '')), '');
    select p.id, p.name, p.price, p.sizes, st.available, st.variants into v_prod
    from public.products p join public.product_stock st on st.product_id = p.id
    where p.id = (v_item->>'product_id')::uuid and p.shop_id = v_shop.id
      and p.is_published and not p.is_archived;
    if not found then raise exception 'product_unavailable'; end if;
    if v_qty>v_prod.available or
       (cardinality(v_prod.sizes)>0 and coalesce((v_prod.variants->>v_size)::bigint,0)<v_qty) then raise exception 'out_of_stock:%', v_prod.name; end if;
    if v_size is not null and not (v_size = any (v_prod.sizes)) then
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
  insert into public.sales (shop_id, product_id, order_id, ticket, size, date, qty, unit_cost, unit_price, note, created_by)
  select oi.shop_id, oi.product_id, p_order, p_order, oi.size, p_date, oi.qty, p.unit_cost, oi.unit_price,
         'Заказ #' || v_o.number || coalesce(' (' || oi.size || ')', ''), auth.uid()
  from public.order_items oi join public.products p on p.id = oi.product_id
  where oi.order_id = p_order;

end $$;

commit;
