drop function if exists set_order_status(uuid,text,text,text,text);

create function set_order_status(p_order_id uuid, next_status text, note text default null,
                                 courier text default null, tracking text default null)
returns void language plpgsql security definer set search_path=public as $$
declare old_status text; o record; new_status_enum order_status;
begin
  if not has_role('super_admin','admin','order_manager') then raise exception 'Not allowed'; end if;
  begin
    new_status_enum:=next_status::order_status;
  exception when invalid_text_representation then
    raise exception 'Invalid order status';
  end;
  select status::text,payment_method,payment_status into o
    from orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  old_status:=o.status;
  if old_status=next_status then return; end if;
  if next_status='cancelled' and old_status not in ('pending','confirmed','processing')
  then raise exception 'Order cannot be cancelled'; end if;

  if next_status='delivered' and o.payment_method='cod' then
    update orders set payment_status='paid',status=new_status_enum,courier_name=courier,tracking_number=tracking,
                      delivery_date=now(),tracking_note=note,updated_at=now() where id=p_order_id;
  else
    update orders set status=new_status_enum,courier_name=courier,tracking_number=tracking,
                      dispatch_date=case when next_status='shipped' then coalesce(dispatch_date,now()) else dispatch_date end,
                      delivery_date=case when next_status='delivered' then now() else delivery_date end,
                      tracking_note=note,updated_at=now() where id=p_order_id;
  end if;
  insert into order_status_history(order_id,previous_status,new_status,note,actor)
    values(p_order_id,old_status,next_status,note,auth.uid());
  insert into shipments(order_id,courier_name,tracking_number,status,dispatch_date,delivery_date,note)
    values(p_order_id,courier,tracking,next_status,
           case when next_status='shipped' then now() else null end,
           case when next_status='delivered' then now() else null end,note)
    on conflict(order_id) do update set courier_name=excluded.courier_name,tracking_number=excluded.tracking_number,status=excluded.status,
      dispatch_date=coalesce(shipments.dispatch_date,excluded.dispatch_date),delivery_date=coalesce(shipments.delivery_date,excluded.delivery_date),
      note=excluded.note,updated_at=now();
  if next_status='cancelled' then
    update product_variants pv set stock=pv.stock+oi.quantity
      from order_items oi where oi.order_id=p_order_id and oi.variant_id=pv.id;
    update coupons set used_count=greatest(0,used_count-1)
      where id in(select coupon_id from coupon_usage where order_id=p_order_id);
    delete from coupon_usage where order_id=p_order_id;
  end if;
end $$;

revoke execute on function set_order_status(uuid,text,text,text,text) from public, anon;
grant execute on function set_order_status(uuid,text,text,text,text) to authenticated;
