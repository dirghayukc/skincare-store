alter table profiles add column email text;
update profiles p set email = u.email from auth.users u where u.id = p.id;
create function profile_email() returns trigger language plpgsql security definer set search_path = public as $$
begin new.email := (select email from auth.users where id = new.id); return new; end $$;
create trigger profile_email before insert on profiles for each row execute function profile_email();
