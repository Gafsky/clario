-- New accounts take their display name from the sign-in provider (Google
-- sends full_name/name). The person can change it later.

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''));
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, nullif(left(v_name, 80), ''))
  on conflict do nothing;
  return new;
end $$;

revoke all on function private.handle_new_user() from public, anon, authenticated;
