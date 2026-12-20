-- Imported products start hidden from the catalog until the owner adds photos and publishes them
create or replace function public.import_product_id(p_shop uuid, p_name text) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid; v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select id into v_id from public.products where shop_id = p_shop and lower(name) = lower(v_name);
  if v_id is null then
    if v_name = '' then raise exception 'empty product name'; end if;
    insert into public.products (shop_id, name, is_published) values (p_shop, v_name, false) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.import_data(p_shop uuid, p_products jsonb, p_purchases jsonb, p_sales jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_pid uuid; n_prod int := 0; n_pur int := 0; n_sal int := 0;
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;

  for r in select * from jsonb_array_elements(coalesce(p_products, '[]')) loop
    insert into public.products (shop_id, name, site_price, delivery_cost, markup, is_published)
    values (p_shop, r->>'name', coalesce((r->>'site_price')::numeric, 0),
            coalesce((r->>'delivery_cost')::numeric, 0), coalesce((r->>'markup')::numeric, 0), false)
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
revoke execute on function public.import_product_id(uuid, text) from public, anon, authenticated;
revoke execute on function public.owns_photo_path(text) from public, anon;
