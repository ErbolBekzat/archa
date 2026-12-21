-- Run on a disposable migrated database as a signed-in owner with a free shop slot.
begin;
do $$
declare
 slug_test text := 'test-'||left(gen_random_uuid()::text,8);
 sid uuid; pid uuid; oid uuid; line jsonb; balance public.product_stock;
begin
 sid := public.create_shop(slug_test,'Test shop');
 insert into public.products(shop_id,name,sizes,site_price) values(sid,'Dress',array['S','M'],30) returning id into pid;
 insert into public.purchases(shop_id,product_id,size,qty) values(sid,pid,'M',3);
 line := jsonb_build_object('size','M','product_id',pid,'qty',2);
 if public.get_catalog(slug_test)#>'{products,0,available_sizes}' is distinct from '["M"]'::jsonb then
   raise exception 'incorrect sizes';
 end if;
 begin
   perform public.place_order(slug_test,'Customer','123456','','form',jsonb_build_array(line,line));
   raise exception 'duplicate lines exceeded inventory';
 exception when others then
   if sqlerrm not like 'out_of_stock:%' then raise; end if;
 end;
 perform public.place_order(slug_test,'Customer','123456','','form',jsonb_build_array(line));
 select * into strict balance from public.product_stock where product_id=pid;
 if balance.available<>1 or balance.stock<>3 then raise exception 'reservation failed'; end if;
 begin
   insert into public.sales(shop_id,product_id,size,qty) values(sid,pid,'M',2);
   raise exception 'POS ignored reservation';
 exception when others then
   if sqlerrm not like 'out_of_stock:%' then raise; end if;
 end;
 update public.orders set status='cancelled' where shop_id=sid;
 perform public.place_order(slug_test,'Customer','123456','','form',jsonb_build_array(line));
 select id into strict oid from public.orders where shop_id=sid and status='new';
 perform public.complete_order(oid);
 insert into public.adjustments(product_id,shop_id,size,delta,reason) values(pid,sid,'M',1,'audit');
 select * into strict balance from public.product_stock where product_id=pid;
 if balance.stock<>2 or balance.available<>2 or balance.sold<>2 or balance.variants->>'M' is distinct from '2'
    or balance.revenue<>60 then raise exception 'incorrect completion or adjustment'; end if;
end $$;
rollback;
