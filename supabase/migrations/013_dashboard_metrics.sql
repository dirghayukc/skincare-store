create or replace function dashboard_metrics()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not has_role('super_admin','admin','order_manager','product_manager') then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'total_revenue', coalesce((select sum(total) from orders where payment_status='paid' and status not in ('cancelled','refunded')),0),
    'today_sales', coalesce((select sum(total) from orders where payment_status='paid' and status not in ('cancelled','refunded') and created_at>=date_trunc('day',now())),0),
    'monthly_revenue', coalesce((select sum(total) from orders where payment_status='paid' and status not in ('cancelled','refunded') and created_at>=date_trunc('month',now())),0),
    'total_orders', (select count(*) from orders),
    'pending_orders', (select count(*) from orders where status='pending'),
    'completed_orders', (select count(*) from orders where status='delivered'),
    'cancelled_orders', (select count(*) from orders where status='cancelled'),
    'total_customers', (select count(*) from profiles),
    'total_products', (select count(*) from products where archived_at is null),
    'low_stock_products', (select count(*) from product_variants where stock>0 and stock<=low_stock_at),
    'out_of_stock_products', (select count(*) from product_variants where stock=0),
    'paid_payments', (select count(*) from payments where status='paid'),
    'failed_payments', (select count(*) from payments where status='failed'),
    'pending_payments', (select count(*) from payments where status='unpaid'),
    'refunds', coalesce((select sum(amount) from refunds where status in ('refunded','partially_refunded')),0)
  );
end
$$;
revoke execute on function dashboard_metrics() from public, anon;
grant execute on function dashboard_metrics() to authenticated;
