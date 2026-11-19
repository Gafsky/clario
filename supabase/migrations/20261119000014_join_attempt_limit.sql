-- =============================================================================
-- Guessing invite codes: at most 10 wrong codes per person per hour.
--
-- A wrong code is recorded, so join_business now answers it with null instead
-- of an error (an error would undo the record). After 10 wrong codes in an
-- hour it refuses with too_many_attempts, even for a right code.
-- =============================================================================

create table public.join_attempts (
  user_id      uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index join_attempts_user_time on public.join_attempts (user_id, attempted_at desc);

-- Only reachable through join_business.
alter table public.join_attempts enable row level security;
revoke all on public.join_attempts from public, anon, authenticated;

create or replace function public.join_business(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_invite public.business_invites;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select count(*) from public.join_attempts
       where user_id = v_user and attempted_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  select * into v_invite from public.business_invites
   where code_hash = private.invite_hash(coalesce(p_code, ''))
     and used_at is null and canceled_at is null and expires_at > now()
   for update;
  if not found then
    -- Wrong, used, canceled or expired: the same answer for all of them.
    insert into public.join_attempts (user_id) values (v_user);
    delete from public.join_attempts where attempted_at < now() - interval '1 day';
    return null;
  end if;
  if exists (select 1 from public.business_members where business_id = v_invite.business_id and user_id = v_user and status = 'active') then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if not private.has_plus(v_invite.business_id) then
    raise exception 'plus_required: staff accounts' using errcode = 'P0001';
  end if;

  -- Someone who was removed earlier comes back with the invite's role.
  insert into public.business_members (business_id, user_id, role)
  values (v_invite.business_id, v_user, v_invite.role)
  on conflict (business_id, user_id) do update
    set role = excluded.role, status = 'active', joined_at = now(), revoked_at = null, revoked_by = null;

  update public.business_invites set used_by = v_user, used_at = now() where id = v_invite.id;
  return v_invite.business_id;
end $$;
