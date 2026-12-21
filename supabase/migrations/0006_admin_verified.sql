-- Platform admin list also shows the verified badge
drop function public.admin_list_shops();
create function public.admin_list_shops()
returns table (id uuid, slug text, name text, is_active boolean, verified boolean, created_at timestamptz,
               owner_email text, products bigint, sales bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.is_active, s.verified, s.created_at,
         (select u.email::text from public.shop_members m join auth.users u on u.id = m.user_id
          where m.shop_id = s.id and m.role = 'owner' order by m.created_at limit 1),
         (select count(*) from public.products p where p.shop_id = s.id),
         (select count(*) from public.sales x where x.shop_id = s.id)
  from public.shops s
  where public.is_platform_admin()
  order by s.created_at desc
$$;
revoke execute on function public.admin_list_shops() from public, anon;
grant execute on function public.admin_list_shops() to authenticated;
