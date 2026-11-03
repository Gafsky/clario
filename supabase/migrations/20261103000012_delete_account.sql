-- =============================================================================
-- Clario: deleting your account (Apple guideline 5.1.1(v), Google Play's
-- account deletion policy).
--
-- delete_my_account():
--   * every business the person owns is erased, with all of its records;
--   * businesses they only work in are left (their access ends); what they
--     recorded there stays with that business, because it is that business's
--     history, but nothing that identifies them is kept;
--   * their sign-in is deleted.
-- =============================================================================

-- Ledger and audit rows never change. The one exception: private.erase_business
-- removes a whole business. It marks its own transaction with
-- clario.erasing_business, which the API cannot set, and the API roles can
-- never use the exception directly.
create or replace function private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE'
     and current_user not in ('anon', 'authenticated')
     and current_setting('clario.erasing_business', true) = to_jsonb(old) ->> 'business_id' then
    return old;
  end if;
  raise exception '% is append-only; record a reversal instead', tg_table_name
    using errcode = '55000';
end $$;

-- tg_argv[0] = column holding the business id, tg_argv[1] = column holding the record id.
create or replace function private.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  -- A business being erased leaves no log behind.
  if current_setting('clario.erasing_business', true) = coalesce(v_new, v_old) ->> tg_argv[0] then
    return coalesce(new, old);
  end if;

  -- Stock moves are explained by the ledger; don't log them twice.
  if tg_op = 'UPDATE'
     and (v_old - 'updated_at' - 'stock_quantity') = (v_new - 'updated_at' - 'stock_quantity') then
    return new;
  end if;

  insert into public.audit_log (business_id, actor_id, action, table_name, record_id, old_data, new_data)
  values (
    (coalesce(v_new, v_old) ->> tg_argv[0])::uuid,
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    (coalesce(v_new, v_old) ->> tg_argv[1])::uuid,
    v_old,
    v_new
  );
  return coalesce(new, old);
end $$;

-- Removes a business and everything in it. Only called by delete_my_account.
create function private.erase_business(p_business_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('clario.erasing_business', p_business_id::text, true);
  delete from public.entry_line_costs where business_id = p_business_id;
  delete from public.entry_lines      where business_id = p_business_id;
  delete from public.entries          where business_id = p_business_id;
  delete from public.debts            where business_id = p_business_id;
  delete from public.product_costs    where business_id = p_business_id;
  delete from public.products         where business_id = p_business_id;
  delete from public.business_members where business_id = p_business_id;
  delete from public.audit_log        where business_id = p_business_id;
  delete from public.businesses       where id = p_business_id; -- subscriptions go with it
  perform set_config('clario.erasing_business', '', true);
end $$;

-- When the person's id is still on records in someone else's business, the
-- sign-in can't be removed outright. Instead everything that identifies them
-- goes, and the sign-in can never be used again (signing in with the same
-- Google or Apple account later starts a brand-new account).
create function private.forget_user(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set display_name = null where user_id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  delete from auth.identities where user_id = p_user_id;
  update auth.users
     set email = null, phone = null,
         raw_user_meta_data = '{}'::jsonb, raw_app_meta_data = '{}'::jsonb,
         banned_until = 'infinity', deleted_at = now()
   where id = p_user_id;
end $$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_business uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  for v_business in
    select business_id from public.business_members
     where user_id = v_user and role = 'owner' and status = 'active'
  loop
    perform private.erase_business(v_business);
  end loop;

  update public.business_members
     set status = 'revoked', revoked_at = now(), revoked_by = v_user
   where user_id = v_user and status = 'active';

  begin
    delete from auth.users where id = v_user; -- the profile goes with it
  exception when foreign_key_violation then
    perform private.forget_user(v_user);
  end;
end $$;

grant execute on function public.delete_my_account() to authenticated;
