-- GLOW FOREVER order numbering and status integrity
alter table orders alter column order_number set default
  'GF-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('order_seq')::text, 6, '0');

create or replace function order_change() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if old.status in ('cancelled','refunded') and new.status <> old.status then
    raise exception 'Order is closed';
  end if;
  if new.status='delivered' and new.payment_method='cod' then
    new.payment_status:='paid';
  end if;
  new.updated_at:=now();
  return new;
end $$;

alter table orders
  add column if not exists cancelled_at timestamptz,
  add column if not exists refund_requested_at timestamptz,
  add column if not exists returned_at timestamptz;
