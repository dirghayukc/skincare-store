-- GLOW FOREVER production commerce hardening

alter table products
  add column if not exists archived_at timestamptz,
  add column if not exists is_bestseller boolean not null default false,
  add column if not exists subcategory text;

alter table coupons
  add column if not exists starts_at timestamptz,
  add column if not exists max_discount numeric(10,2),
  add column if not exists per_customer_limit int;

alter table coupon_usage
  add column if not exists used_at timestamptz not null default now();

alter table orders
  add column if not exists customer_name text,
  add column if not exists customer_email text,
  add column if not exists customer_phone text,
  add column if not exists currency text not null default 'NPR',
  add column if not exists idempotency_key text,
  add column if not exists courier_name text,
  add column if not exists tracking_number text,
  add column if not exists dispatch_date timestamptz,
  add column if not exists delivery_date timestamptz,
  add column if not exists tracking_note text,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists orders_idempotency_key_idx
  on orders (user_id, idempotency_key) where idempotency_key is not null;

alter table order_items
  add column if not exists sku text,
  add column if not exists variant_label text,
  add column if not exists snapshot jsonb not null default '{}';

create table if not exists order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders on delete cascade,
  previous_status text,
  new_status text not null,
  note text,
  actor uuid references profiles,
  created_at timestamptz not null default now()
);

create table if not exists shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders on delete cascade,
  courier_name text,
  tracking_number text,
  tracking_url text,
  status text not null default 'pending',
  dispatch_date timestamptz,
  delivery_date timestamptz,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  payment_id uuid references payments,
  amount numeric(10,2) not null check (amount > 0),
  status text not null default 'refund_pending' check (status in ('refund_pending','approved','processing','partially_refunded','refunded','rejected','failed')),
  reason text,
  gateway_ref text,
  raw jsonb,
  approved_by uuid references profiles,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid references payments on delete cascade,
  order_id uuid references orders on delete cascade,
  event_type text not null,
  provider_status text,
  raw jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists stock_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  variant_id uuid not null references product_variants on delete cascade,
  quantity int not null check (quantity > 0),
  status text not null default 'reserved' check (status in ('reserved','consumed','released','expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (order_id, variant_id)
);

create table if not exists support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles,
  name text,
  email text,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','pending','resolved','closed')),
  assigned_to uuid references profiles,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table inventory_logs
  add column if not exists previous_stock int,
  add column if not exists new_stock int,
  add column if not exists reference text;

create index if not exists orders_status_created_idx on orders(status, created_at desc);
create index if not exists payments_status_created_idx on payments(status, created_at desc);
create index if not exists inventory_logs_variant_idx on inventory_logs(variant_id, created_at desc);
create index if not exists stock_reservations_expiry_idx on stock_reservations(status, expires_at);
create index if not exists order_status_history_order_idx on order_status_history(order_id, created_at desc);

create or replace function quote_order(items jsonb, coupon text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r record; c coupons; s store_settings;
  sub numeric := 0; disc numeric := 0; fee numeric := 0; tx numeric := 0; total numeric := 0;
  qty int; vid uuid;
begin
  if coalesce(jsonb_array_length(items), 0) = 0 then raise exception 'Cart is empty'; end if;
  for r in select (e->>'variant_id')::uuid variant_id, sum((e->>'quantity')::int) quantity
           from jsonb_array_elements(items) e group by 1 loop
    qty := r.quantity;
    vid := r.variant_id;
    if qty < 1 then raise exception 'Invalid quantity'; end if;
    select pv.* into r from product_variants pv
      join products p on p.id=pv.product_id
      where pv.id=vid and p.status='published' and pv.stock >= qty;
    if not found then raise exception 'Item unavailable or insufficient stock'; end if;
    sub := sub + coalesce(r.sale_price, r.price) * qty;
  end loop;

  if nullif(coupon,'') is not null then
    select * into c from coupons where code=upper(coupon) for update;
    if not found or not c.active
       or (c.starts_at is not null and c.starts_at > now())
       or (c.expires_at is not null and c.expires_at < now())
       or sub < c.min_purchase
       or (c.usage_limit is not null and c.used_count >= c.usage_limit)
    then raise exception 'Coupon not valid'; end if;
    if c.per_customer_limit is not null and auth.uid() is not null and
       (select count(*) from coupon_usage where coupon_id=c.id and user_id=auth.uid()) >= c.per_customer_limit
    then raise exception 'Coupon usage limit reached'; end if;
    disc := case c.kind when 'percent' then round(sub*c.value/100,2) else c.value end;
    if c.max_discount is not null then disc := least(disc,c.max_discount); end if;
    disc := least(sub,disc);
  end if;
  select * into s from store_settings limit 1;
  fee := case when sub-disc >= coalesce(s.free_shipping_over,0) then 0 else coalesce(s.shipping_fee,0) end;
  tx := round((sub-disc)*coalesce(s.tax_percent,0)/100,2);
  total := sub-disc+fee+tx;
  return jsonb_build_object('subtotal',sub,'discount',disc,'shipping',fee,'tax',tx,'total',total);
end $$;

create or replace function place_order_secure(items jsonb, ship jsonb, bill jsonb, method pay_method,
                                             coupon text default null, idempotency_key text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare oid uuid; r record; c coupons; s store_settings;
  sub numeric:=0; disc numeric:=0; fee numeric:=0; tx numeric:=0;
  qty int; vid uuid; unit numeric; p_name text; p_sku text; p_label text;
begin
  if auth.uid() is null or exists(select 1 from profiles where id=auth.uid() and suspended)
  then raise exception 'Not allowed'; end if;
  if coalesce(jsonb_array_length(items),0)=0 then raise exception 'Cart is empty'; end if;
  if idempotency_key is not null then
    select id into oid from orders where user_id=auth.uid() and idempotency_key=idempotency_key;
    if found then return oid; end if;
  end if;
  insert into orders(user_id,payment_method,shipping_address,billing_address,customer_name,customer_email,customer_phone,currency,idempotency_key)
  values(auth.uid(),method,ship,bill,ship->>'full_name',(select email from profiles where id=auth.uid()),ship->>'phone','NPR',idempotency_key)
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

revoke execute on function place_order_secure from public, anon;
grant execute on function place_order_secure to authenticated;

create or replace function adjust_inventory(variant uuid, change_amount int, reason text, reference text default null)
returns void language plpgsql security definer set search_path = public as $$
declare old_stock int; new_stock int;
begin
  if not has_role('super_admin','admin','product_manager') then raise exception 'Not allowed'; end if;
  if change_amount=0 then raise exception 'Stock change cannot be zero'; end if;
  select stock into old_stock from product_variants where id=variant for update;
  if not found then raise exception 'Variant not found'; end if;
  new_stock:=old_stock+change_amount;
  if new_stock<0 then raise exception 'Negative inventory is not allowed'; end if;
  update product_variants set stock=new_stock where id=variant;
  insert into inventory_logs(variant_id,change,reason,actor,previous_stock,new_stock,reference)
    values(variant,change_amount,reason,auth.uid(),old_stock,new_stock,reference);
end $$;
revoke execute on function adjust_inventory from public, anon;
grant execute on function adjust_inventory to authenticated;

create or replace function set_order_status(order_id uuid, next_status text, note text default null,
                                            courier text default null, tracking text default null)
returns void language plpgsql security definer set search_path = public as $$
declare old_status text; o record;
begin
  if not has_role('super_admin','admin','order_manager') then raise exception 'Not allowed'; end if;
  select status,payment_method,payment_status into o from orders where id=order_id for update;
  if not found then raise exception 'Order not found'; end if;
  old_status:=o.status;
  if old_status=next_status then return; end if;
  if next_status='cancelled' and old_status not in ('pending','confirmed','processing') then raise exception 'Order cannot be cancelled'; end if;
  if next_status='delivered' and o.payment_method='cod' then
    update orders set payment_status='paid',status=next_status,courier_name=courier,tracking_number=tracking,delivery_date=now(),
                      tracking_note=note,updated_at=now() where id=order_id;
  else
    update orders set status=next_status,courier_name=courier,tracking_number=tracking,
                      dispatch_date=case when next_status='shipped' then coalesce(dispatch_date,now()) else dispatch_date end,
                      delivery_date=case when next_status='delivered' then now() else delivery_date end,
                      tracking_note=note,updated_at=now() where id=order_id;
  end if;
  insert into order_status_history(order_id,previous_status,new_status,note,actor) values(order_id,old_status,next_status,note,auth.uid());
  insert into shipments(order_id,courier_name,tracking_number,status,dispatch_date,delivery_date,note)
    values(order_id,courier,tracking,next_status,
           case when next_status='shipped' then now() else null end,
           case when next_status='delivered' then now() else null end,note)
    on conflict(order_id) do update set courier_name=excluded.courier_name,tracking_number=excluded.tracking_number,status=excluded.status,
      dispatch_date=coalesce(shipments.dispatch_date,excluded.dispatch_date),delivery_date=coalesce(shipments.delivery_date,excluded.delivery_date),
      note=excluded.note,updated_at=now();
  if next_status='cancelled' then
    update product_variants pv set stock=pv.stock+oi.quantity
      from order_items oi where oi.order_id=order_id and oi.variant_id=pv.id;
    update coupons set used_count=greatest(0,used_count-1) where id in(select coupon_id from coupon_usage where order_id=order_id);
    delete from coupon_usage where order_id=order_id;
  end if;
end $$;
revoke execute on function set_order_status from public, anon;
grant execute on function set_order_status to authenticated;

alter table order_status_history enable row level security;
alter table shipments enable row level security;
alter table refunds enable row level security;
alter table payment_events enable row level security;
alter table stock_reservations enable row level security;
alter table support_requests enable row level security;

create policy order_history_read on order_status_history for select using (
  exists(select 1 from orders o where o.id=order_id and (o.user_id=auth.uid() or has_role('super_admin','admin','order_manager')))
);
create policy shipments_read on shipments for select using (
  exists(select 1 from orders o where o.id=order_id and (o.user_id=auth.uid() or has_role('super_admin','admin','order_manager')))
);
create policy refunds_read on refunds for select using (
  exists(select 1 from orders o where o.id=order_id and (o.user_id=auth.uid() or has_role('super_admin','admin','order_manager')))
);
create policy payment_events_read on payment_events for select using (
  exists(select 1 from orders o where o.id=order_id and (o.user_id=auth.uid() or has_role('super_admin','admin','order_manager')))
);
create policy reservations_manage on stock_reservations for all using (has_role('super_admin','admin','order_manager'));
create policy support_own on support_requests for all using (user_id=auth.uid() or has_role('super_admin','admin'));
