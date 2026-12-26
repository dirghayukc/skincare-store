-- Phase 1: schema, security, checkout, storage
create type app_role as enum ('super_admin','admin','product_manager','order_manager');
create type order_status as enum ('pending','confirmed','processing','shipped','delivered','cancelled','refunded');
create type pay_method as enum ('cod','esewa','khalti','card');
create type pay_status as enum ('unpaid','paid','failed','refunded');

create table profiles (id uuid primary key references auth.users on delete cascade, full_name text, phone text, suspended boolean not null default false);
create table user_roles (user_id uuid references profiles on delete cascade, role app_role, primary key (user_id, role));
create table addresses (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references profiles on delete cascade, full_name text not null, phone text not null, line1 text not null, city text not null, district text, postal_code text, is_default boolean not null default false);
create table categories (id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique, description text, image_url text, visible boolean not null default true);
create table products (id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique, brand text, short_description text, description text, ingredients text, how_to_use text, benefits text[] not null default '{}', skin_types text[] not null default '{}', concerns text[] not null default '{}', status text not null default 'draft' check (status in ('draft','published','archived')), featured boolean not null default false, created_at timestamptz not null default now());
create table product_variants (id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade, label text not null, sku text not null unique, price numeric(10,2) not null check (price >= 0), sale_price numeric(10,2) check (sale_price >= 0 and sale_price < price), stock int not null default 0 check (stock >= 0), low_stock_at int not null default 5);
create table product_images (id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade, kind text not null default 'image' check (kind in ('image','video','model')), url text not null, alt text, position int not null default 0);
create table product_categories (product_id uuid references products on delete cascade, category_id uuid references categories on delete cascade, primary key (product_id, category_id));
create table related_products (product_id uuid references products on delete cascade, related_id uuid references products on delete cascade, primary key (product_id, related_id));
create table wishlists (id uuid primary key default gen_random_uuid(), user_id uuid not null unique default auth.uid() references profiles on delete cascade);
create table wishlist_items (wishlist_id uuid references wishlists on delete cascade, product_id uuid references products on delete cascade, primary key (wishlist_id, product_id));
create table cart_items (user_id uuid default auth.uid() references profiles on delete cascade, variant_id uuid references product_variants on delete cascade, quantity int not null check (quantity > 0), primary key (user_id, variant_id));
create table coupons (id uuid primary key default gen_random_uuid(), code text not null unique check (code = upper(code)), kind text not null check (kind in ('percent','fixed')), value numeric(10,2) not null check (value > 0 and (kind <> 'percent' or value <= 100)), min_purchase numeric(10,2) not null default 0, usage_limit int, used_count int not null default 0, expires_at timestamptz, active boolean not null default true);
create sequence order_seq;
create table orders (id uuid primary key default gen_random_uuid(), order_number text not null unique default 'ORD-' || to_char(now(),'YYMMDD') || '-' || nextval('order_seq'), user_id uuid not null references profiles, status order_status not null default 'pending', payment_method pay_method not null, payment_status pay_status not null default 'unpaid', shipping_address jsonb not null, billing_address jsonb not null, subtotal numeric(10,2) not null default 0, discount numeric(10,2) not null default 0, shipping numeric(10,2) not null default 0, tax numeric(10,2) not null default 0, total numeric(10,2) not null default 0, created_at timestamptz not null default now());
create table order_items (id uuid primary key default gen_random_uuid(), order_id uuid not null references orders on delete cascade, variant_id uuid references product_variants on delete set null, name text not null, unit_price numeric(10,2) not null, quantity int not null check (quantity > 0));
create table payments (id uuid primary key default gen_random_uuid(), order_id uuid not null references orders, provider pay_method not null, provider_ref text, amount numeric(10,2) not null, status pay_status not null, raw jsonb, created_at timestamptz not null default now(), unique (provider, provider_ref));
create table coupon_usage (coupon_id uuid references coupons, order_id uuid references orders on delete cascade, user_id uuid references profiles, primary key (coupon_id, order_id));
create table reviews (id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade, user_id uuid not null default auth.uid() references profiles, rating int not null check (rating between 1 and 5), body text, image_url text, status text not null default 'pending' check (status in ('pending','approved','rejected')), verified boolean not null default false, unique (product_id, user_id));
create table banners (id uuid primary key default gen_random_uuid(), placement text not null, title text, image_url text, link text, active boolean not null default true);
create table homepage_sections (key text primary key, content jsonb not null default '{}', position int not null default 0, visible boolean not null default true);
create table testimonials (id uuid primary key default gen_random_uuid(), author text not null, body text not null, rating int check (rating between 1 and 5), visible boolean not null default false);
create table faqs (id uuid primary key default gen_random_uuid(), question text not null, answer text not null, position int not null default 0, visible boolean not null default true);
create table inventory_logs (id bigint generated always as identity primary key, variant_id uuid references product_variants on delete cascade, change int not null, reason text, actor uuid, created_at timestamptz not null default now());
create table notifications (id bigint generated always as identity primary key, kind text not null, message text not null, read boolean not null default false, created_at timestamptz not null default now());
create table store_settings (id int primary key default 1 check (id = 1), store_name text not null default 'GLOW FOREVER', currency text not null default 'NPR', shipping_fee numeric(10,2) not null default 0, free_shipping_over numeric(10,2), tax_percent numeric(5,2) not null default 0, public jsonb not null default '{}');
insert into store_settings default values;
create table newsletter_subscribers (email text primary key check (email ~* '^[^@\s]+@[^@\s]+$'), created_at timestamptz not null default now());
create table admin_audit_logs (id bigint generated always as identity primary key, actor uuid, action text, table_name text, row_data jsonb, created_at timestamptz not null default now());

create index on product_variants (product_id);
create index on product_images (product_id, position);
create index on products (status, created_at desc);
create index on orders (user_id, created_at desc);
create index on order_items (order_id);
create index on reviews (product_id, status);

create function has_role(variadic r app_role[]) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from user_roles u join profiles p on p.id = u.user_id where u.user_id = auth.uid() and not p.suspended and u.role = any(r)) $$;

create function new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name) values (new.id, new.raw_user_meta_data->>'full_name');
  insert into notifications (kind, message) values ('customer', 'New customer registered');
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

create function set_suspended(target uuid, value boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_role('super_admin','admin') or exists (select 1 from user_roles where user_id = target and role = 'super_admin') then
    raise exception 'Not allowed';
  end if;
  update profiles set suspended = value where id = target;
end $$;

-- The only way to create an order. Prices and totals come from the database.
create function place_order(items jsonb, ship jsonb, bill jsonb, method pay_method, coupon text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare oid uuid; i record; v record; c coupons; s store_settings; sub numeric := 0; disc numeric := 0; fee numeric; tx numeric;
begin
  if auth.uid() is null or exists (select 1 from profiles where id = auth.uid() and suspended) then raise exception 'Not allowed'; end if;
  if coalesce(jsonb_array_length(items), 0) = 0 then raise exception 'Cart is empty'; end if;
  insert into orders (user_id, payment_method, shipping_address, billing_address) values (auth.uid(), method, ship, bill) returning id into oid;
  perform set_config('app.reason', 'order ' || oid, true);
  for i in select (e->>'variant_id')::uuid vid, sum((e->>'quantity')::int) qty, min((e->>'quantity')::int) low from jsonb_array_elements(items) e group by 1 order by 1 loop
    if i.low is null or i.low < 1 then raise exception 'Invalid quantity'; end if;
    select pv.*, p.name pname into v from product_variants pv join products p on p.id = pv.product_id where pv.id = i.vid and p.status = 'published' for update of pv;
    if not found or v.stock < i.qty then raise exception 'Item unavailable or insufficient stock'; end if;
    update product_variants set stock = stock - i.qty where id = i.vid;
    insert into order_items (order_id, variant_id, name, unit_price, quantity) values (oid, i.vid, v.pname || ' - ' || v.label, coalesce(v.sale_price, v.price), i.qty);
    sub := sub + coalesce(v.sale_price, v.price) * i.qty;
  end loop;
  if nullif(coupon, '') is not null then
    select * into c from coupons where code = upper(coupon) for update;
    if not found or not c.active or c.expires_at < now() or sub < c.min_purchase or c.used_count >= c.usage_limit then raise exception 'Coupon not valid'; end if;
    disc := least(sub, case c.kind when 'percent' then round(sub * c.value / 100, 2) else c.value end);
    update coupons set used_count = used_count + 1 where id = c.id;
    insert into coupon_usage values (c.id, oid, auth.uid());
  end if;
  select * into s from store_settings;
  fee := case when sub - disc >= s.free_shipping_over then 0 else s.shipping_fee end;
  tx := round((sub - disc) * s.tax_percent / 100, 2);
  update orders set subtotal = sub, discount = disc, shipping = fee, tax = tx, total = sub - disc + fee + tx where id = oid;
  insert into notifications (kind, message) values ('order', 'New order ' || oid);
  return oid;
end $$;
revoke execute on function place_order, set_suspended from public, anon;
grant execute on function place_order, set_suspended to authenticated;

create function order_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status in ('cancelled','refunded') and new.status <> old.status then raise exception 'Order is closed'; end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update product_variants pv set stock = pv.stock + oi.quantity from order_items oi where oi.order_id = new.id and oi.variant_id = pv.id;
    update coupons set used_count = used_count - 1 where id in (select coupon_id from coupon_usage where order_id = new.id);
    delete from coupon_usage where order_id = new.id;
  end if;
  if new.status = 'delivered' and new.payment_method = 'cod' then new.payment_status := 'paid'; end if;
  return new;
end $$;
create trigger order_change before update of status on orders for each row execute function order_change();

create function stock_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into inventory_logs (variant_id, change, reason, actor) values (new.id, new.stock - old.stock, current_setting('app.reason', true), auth.uid());
  if new.stock <= new.low_stock_at and old.stock > old.low_stock_at then
    insert into notifications (kind, message) values ('low_stock', 'Low stock: ' || new.sku);
  end if;
  return new;
end $$;
create trigger stock_log after update of stock on product_variants for each row when (old.stock <> new.stock) execute function stock_log();

create function review_check() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.status := 'pending';
  new.verified := exists (select 1 from orders o join order_items oi on oi.order_id = o.id join product_variants pv on pv.id = oi.variant_id where o.user_id = new.user_id and o.status = 'delivered' and pv.product_id = new.product_id);
  insert into notifications (kind, message) values ('review', 'New review awaiting approval');
  return new;
end $$;
create trigger review_check before insert on reviews for each row execute function review_check();

create function audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if has_role('super_admin','admin','product_manager','order_manager') then
    insert into admin_audit_logs (actor, action, table_name, row_data) values (auth.uid(), tg_op, tg_table_name, to_jsonb(case when tg_op = 'DELETE' then old else new end));
  end if;
  return null;
end $$;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
  foreach t in array array['products','product_variants','coupons','orders','user_roles','store_settings'] loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit()', t);
  end loop;
  -- catalog: product staff write
  foreach t in array array['categories','products','product_variants','product_images','product_categories','related_products'] loop
    execute format($p$create policy staff on %I for all using (has_role('super_admin','admin','product_manager'))$p$, t);
  end loop;
  -- content and marketing: admins write
  foreach t in array array['banners','homepage_sections','testimonials','faqs','store_settings','coupons'] loop
    execute format($p$create policy admins on %I for all using (has_role('super_admin','admin'))$p$, t);
  end loop;
  foreach t in array array['addresses','wishlists','cart_items'] loop
    execute format('create policy own on %I for all using (user_id = auth.uid())', t);
  end loop;
end $$;

create policy read on categories for select using (visible);
create policy read on products for select using (status = 'published');
create policy read on product_variants for select using (exists (select 1 from products p where p.id = product_id));
create policy read on product_images for select using (exists (select 1 from products p where p.id = product_id));
create policy read on product_categories for select using (exists (select 1 from products p where p.id = product_id));
create policy read on related_products for select using (exists (select 1 from products p where p.id = product_id));
create policy read on banners for select using (active);
create policy read on homepage_sections for select using (visible);
create policy read on testimonials for select using (visible);
create policy read on faqs for select using (visible);
create policy read on store_settings for select using (true);
create policy own on wishlist_items for all using (exists (select 1 from wishlists w where w.id = wishlist_id and w.user_id = auth.uid()));
create policy read on profiles for select using (id = auth.uid() or has_role('super_admin','admin','order_manager'));
create policy edit on profiles for update using (id = auth.uid());
create policy read on user_roles for select using (user_id = auth.uid() or has_role('super_admin'));
create policy manage on user_roles for all using (has_role('super_admin'));
create policy read on orders for select using (user_id = auth.uid() or has_role('super_admin','admin','order_manager'));
create policy staff on orders for update using (has_role('super_admin','admin','order_manager'));
create policy read on order_items for select using (exists (select 1 from orders o where o.id = order_id));
create policy read on payments for select using (exists (select 1 from orders o where o.id = order_id));
create policy read on coupon_usage for select using (has_role('super_admin','admin'));
create policy read on reviews for select using (status = 'approved' or user_id = auth.uid());
create policy add on reviews for insert with check (user_id = auth.uid());
create policy admins on reviews for all using (has_role('super_admin','admin'));
create policy staff on inventory_logs for select using (has_role('super_admin','admin','product_manager'));
create policy staff on notifications for all using (has_role('super_admin','admin'));
create policy join_list on newsletter_subscribers for insert with check (true);
create policy admins on newsletter_subscribers for select using (has_role('super_admin','admin'));
create policy read on admin_audit_logs for select using (has_role('super_admin'));

-- column limits: users cannot unsuspend themselves; staff cannot edit money fields
revoke update on profiles, orders from anon, authenticated;
grant update (full_name, phone) on profiles to authenticated;
grant update (status) on orders to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 26214400, array['image/jpeg','image/png','image/webp','video/mp4','model/gltf-binary']);
create policy media_staff on storage.objects for all to authenticated
using (bucket_id = 'media' and public.has_role('super_admin','admin','product_manager'))
with check (bucket_id = 'media' and public.has_role('super_admin','admin','product_manager'));
