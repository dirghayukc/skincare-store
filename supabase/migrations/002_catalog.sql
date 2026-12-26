-- units sold per product, without exposing anyone's orders
create function product_sales() returns table (product_id uuid, sold bigint) language sql stable security definer set search_path = public as
$$ select pv.product_id, sum(oi.quantity) from order_items oi join orders o on o.id = oi.order_id join product_variants pv on pv.id = oi.variant_id
   where o.status not in ('cancelled','refunded') and (o.payment_method = 'cod' or o.payment_status = 'paid') group by 1 $$;
grant execute on function product_sales to anon, authenticated;

alter table reviews add column author_name text;
create function review_author() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.author_name := coalesce((select split_part(full_name, ' ', 1) from profiles where id = new.user_id), 'Customer');
  return new;
end $$;
create trigger review_author before insert on reviews for each row execute function review_author();
