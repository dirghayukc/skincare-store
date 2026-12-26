create function order_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from orders where user_id = new.user_id and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Too many orders. Please wait a few minutes.';
  end if;
  return new;
end $$;
create trigger order_limit before insert on orders for each row execute function order_limit();
