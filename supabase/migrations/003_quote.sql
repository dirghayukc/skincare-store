-- Price a cart with the same rules as checkout, then undo everything
create function quote_order(items jsonb, coupon text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare oid uuid; q jsonb;
begin
  begin
    oid := place_order(items, '{}', '{}', 'cod', coupon);
    select to_jsonb(o) into q from orders o where o.id = oid;
    raise exception using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  return q;
end $$;
revoke execute on function quote_order from public, anon;
grant execute on function quote_order to authenticated;
