drop function if exists place_order_secure(jsonb,jsonb,jsonb,pay_method,text,text);

create function place_order_secure(items jsonb, ship jsonb, bill jsonb, method pay_method,
                                             coupon text default null, p_idempotency_key text default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare oid uuid; r record; c coupons; s store_settings;
  sub numeric:=0; disc numeric:=0; fee numeric:=0; tx numeric:=0;
  qty int; vid uuid; unit numeric; p_name text; p_sku text; p_label text;
begin
  if auth.uid() is null or exists(select 1 from profiles where id=auth.uid() and suspended)
  then raise exception 'Not allowed'; end if;
  if coalesce(jsonb_array_length(items),0)=0 then raise exception 'Cart is empty'; end if;

  if p_idempotency_key is not null then
    select o.id into oid from orders o
      where o.user_id=auth.uid() and o.idempotency_key=p_idempotency_key;
    if found then return oid; end if;
  end if;

  insert into orders(user_id,payment_method,shipping_address,billing_address,customer_name,customer_email,customer_phone,currency,idempotency_key)
  values(auth.uid(),method,ship,bill,ship->>'full_name',(select email from profiles where id=auth.uid()),ship->>'phone','NPR',p_idempotency_key)
  returning id into oid;

  for r in select (e->>'variant_id')::uuid variant_id, sum((e->>'quantity')::int) quantity
           from jsonb_array_elements(items) e group by 1 loop
    qty:=r.quantity; vid:=r.variant_id;
    if qty<1 then raise exception 'Invalid quantity'; end if;
    select pv.*,p.name pname into r
      from product_variants pv join products p on p.id=pv.product_id
      where pv.id=vid and p.status='published'
      for update of pv;
    if not found then raise exception 'Item unavailable'; end if;
    if r.stock < qty then raise exception 'Item unavailable or insufficient stock'; end if;
    unit:=coalesce(r.sale_price,r.price);
    p_name:=r.pname; p_sku:=r.sku; p_label:=r.label;
    update product_variants set stock=stock-qty where id=vid;
    insert into inventory_logs(variant_id,change,reason,actor,previous_stock,new_stock,reference)
      values(vid,-qty,'order placed',auth.uid(),r.stock,r.stock-qty,oid::text);
    insert into order_items(order_id,variant_id,name,unit_price,quantity,sku,variant_label,snapshot)
      values(oid,vid,p_name || ' - ' || p_label,unit,qty,p_sku,p_label,jsonb_build_object('name',p_name,'sku',p_sku,'label',p_label,'unit_price',unit));
    sub:=sub+unit*qty;
  end loop;

  if nullif(coupon,'') is not null then
    select * into c from coupons where code=upper(coupon) for update;
    if not found or not c.active
       or (c.starts_at is not null and c.starts_at>now())
       or (c.expires_at is not null and c.expires_at<now())
       or sub<c.min_purchase
       or (c.usage_limit is not null and c.used_count>=c.usage_limit)
       or (c.per_customer_limit is not null and (select count(*) from coupon_usage where coupon_id=c.id and user_id=auth.uid())>=c.per_customer_limit)
    then raise exception 'Coupon not valid'; end if;
    disc:=case c.kind when 'percent' then round(sub*c.value/100,2) else c.value end;
    if c.max_discount is not null then disc:=least(disc,c.max_discount); end if;
    disc:=least(sub,disc);
    update coupons set used_count=used_count+1 where id=c.id;
    insert into coupon_usage(coupon_id,order_id,user_id) values(c.id,oid,auth.uid());
  end if;
  select * into s from store_settings limit 1;
  fee:=case when sub-disc>=coalesce(s.free_shipping_over,0) then 0 else coalesce(s.shipping_fee,0) end;
  tx:=round((sub-disc)*coalesce(s.tax_percent,0)/100,2);
  update orders set subtotal=sub,discount=disc,shipping=fee,tax=tx,total=sub-disc+fee+tx,customer_name=ship->>'full_name',
                   customer_phone=ship->>'phone',customer_email=(select email from profiles where id=auth.uid()),
                   updated_at=now() where id=oid;
  if method in ('esewa','khalti','card') then
    insert into stock_reservations(order_id,variant_id,quantity,expires_at)
      select oid,oi.variant_id,oi.quantity,now()+interval '75 minutes' from order_items oi where oi.order_id=oid;
  end if;
  insert into notifications(kind,message) values('order','New GLOW FOREVER order '||oid);
  return oid;
end $$;

revoke execute on function place_order_secure(jsonb,jsonb,jsonb,pay_method,text,text) from public, anon;
grant execute on function place_order_secure(jsonb,jsonb,jsonb,pay_method,text,text) to authenticated;
