create function mark_paid(payment uuid, response jsonb) returns void language plpgsql security definer set search_path = public as $$
declare p payments; o orders;
begin
  select * into p from payments where id = payment for update;
  if p.status = 'paid' then return; end if;
  update payments set status = 'paid', raw = response where id = payment;
  select * into o from orders where id = p.order_id for update;
  if o.status = 'cancelled' or o.payment_status = 'paid' then
    insert into notifications (kind, message) values ('refund_needed', 'Refund needed for ' || o.order_number);
  end if;
  update orders set payment_status = 'paid' where id = o.id;
  if o.status = 'pending' then update orders set status = 'confirmed' where id = o.id; end if;
end $$;
revoke execute on function mark_paid from public, anon, authenticated;
