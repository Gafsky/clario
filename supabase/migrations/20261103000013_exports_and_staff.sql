-- =============================================================================
-- Clario Plus: exports and staff accounts.
--
-- export_data: the business's records as rows, for the app to turn into a
--   spreadsheet. Only what this person's role may see.
-- Staff: the owner creates a one-time invite code and passes it on however they
--   like; the person signs in and enters it. Codes are stored only as a hash,
--   work once, and expire after 7 days.
-- =============================================================================

create function public.export_data(p_business_id uuid, p_kind text, p_from timestamptz default null, p_to timestamptz default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_costs boolean := private.has_permission(p_business_id, 'products.view_cost');
  v_rows jsonb;
begin
  perform private.require_permission(p_business_id, 'sales.view_all');
  perform private.require_plus(p_business_id);

  if p_kind = 'records' then
    if p_from is null or p_to is null or p_from >= p_to then
      perform private.invalid('period is not valid');
    end if;
    select coalesce(jsonb_agg(r order by r.occurred_at desc), '[]'::jsonb) into v_rows
    from (
      select
        e.occurred_at, e.kind, e.amount_minor, e.counterparty_name, e.note,
        e.reverses_entry_id is not null as is_correction,
        c.label as expense_category,
        (select string_agg(l.quantity::text || ' x ' || p.name, ', ' order by p.name)
           from public.entry_lines l join public.products p on p.id = l.product_id
          where l.entry_id = e.id) as items,
        case when v_costs and e.kind = 'sale' then
          (select sum(lc.cost_total_minor) from public.entry_lines l
             join public.entry_line_costs lc on lc.line_id = l.id where l.entry_id = e.id)
        end as goods_cost_minor
      from public.entries e
      left join public.expense_categories c on c.key = e.expense_category
      where e.business_id = p_business_id and e.occurred_at >= p_from and e.occurred_at < p_to
        and private.can_view_entry(e.business_id, e.kind, e.recorded_by)
      order by e.occurred_at desc
      limit 50000
    ) r;
  elsif p_kind = 'products' then
    select coalesce(jsonb_agg(r order by r.name), '[]'::jsonb) into v_rows
    from (
      select p.name, p.category, p.sku, p.selling_price_minor, p.stock_quantity, p.low_stock_threshold,
             case when v_costs then c.unit_cost_minor end as unit_cost_minor
      from public.products p
      left join public.product_costs c on c.business_id = p.business_id and c.product_id = p.id
      where p.business_id = p_business_id and p.archived_at is null
    ) r;
  elsif p_kind = 'debts' then
    perform private.require_permission(p_business_id, 'debts.view');
    select coalesce(jsonb_agg(r order by r.incurred_on desc), '[]'::jsonb) into v_rows
    from (
      select d.debtor_name, d.reason, d.amount_minor, d.paid_minor, d.balance_minor, d.incurred_on, d.due_on, d.status
      from public.debt_balances d
      where d.business_id = p_business_id
    ) r;
  else
    perform private.invalid('unknown export');
  end if;
  return v_rows;
end $$;

grant execute on function public.export_data(uuid, text, timestamptz, timestamptz) to authenticated;

-- -----------------------------------------------------------------------------
-- Invites
-- -----------------------------------------------------------------------------

create table public.business_invites (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  code_hash   text not null unique,
  role        text not null check (role in ('manager', 'staff')),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_by     uuid references auth.users (id) on delete set null,
  used_at     timestamptz,
  canceled_at timestamptz
);
create index business_invites_business on public.business_invites (business_id, created_at desc);

-- Only reachable through the functions below.
alter table public.business_invites enable row level security;
revoke all on public.business_invites from public, anon, authenticated;

create function private.invite_hash(p_code text) returns text
language sql immutable set search_path = '' as $$
  select encode(pg_catalog.sha256(convert_to(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
$$;

-- 8 characters without look-alikes (no 0/O or 1/I): about a trillion possible codes.
-- 256 is a multiple of the 32 letters, so every letter is equally likely.
create function private.new_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text := '';
  v_bytes bytea;
begin
  for i in 1..2 loop
    -- The first bytes of a random uuid are fully random.
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    for j in 0..3 loop
      v_code := v_code || substr(v_letters, (get_byte(v_bytes, j) % 32) + 1, 1);
    end loop;
  end loop;
  return v_code;
end $$;

create function public.create_staff_invite(p_business_id uuid, p_role text)
returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_code text := private.new_invite_code();
  v_expires timestamptz := now() + interval '7 days';
begin
  perform private.require_permission(p_business_id, 'members.manage');
  perform private.require_plus(p_business_id);
  if p_role is null or p_role not in ('manager', 'staff') then
    perform private.invalid('role must be manager or staff');
  end if;
  if (select count(*) from public.business_invites i
       where i.business_id = p_business_id and i.used_at is null and i.canceled_at is null and i.expires_at > now()) >= 20 then
    perform private.invalid('too many open invites: cancel some first');
  end if;
  insert into public.business_invites (business_id, code_hash, role, created_by, expires_at)
  values (p_business_id, private.invite_hash(v_code), p_role, auth.uid(), v_expires);
  return query select v_code, v_expires;
end $$;
grant execute on function public.create_staff_invite(uuid, text) to authenticated;

create function public.list_staff_invites(p_business_id uuid)
returns table (id uuid, role text, created_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_permission(p_business_id, 'members.manage');
  return query
  select i.id, i.role, i.created_at, i.expires_at
  from public.business_invites i
  where i.business_id = p_business_id and i.used_at is null and i.canceled_at is null and i.expires_at > now()
  order by i.created_at desc;
end $$;
grant execute on function public.list_staff_invites(uuid) to authenticated;

create function public.cancel_staff_invite(p_invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.business_invites where id = p_invite_id;
  if v_business is null then
    perform private.invalid('invite not found');
  end if;
  perform private.require_permission(v_business, 'members.manage');
  update public.business_invites set canceled_at = now() where id = p_invite_id and used_at is null;
end $$;
grant execute on function public.cancel_staff_invite(uuid) to authenticated;

-- Anyone signed in may try a code; a wrong, used, canceled or expired one gets the same answer.
create function public.join_business(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_invite public.business_invites;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_invite from public.business_invites
   where code_hash = private.invite_hash(coalesce(p_code, ''))
     and used_at is null and canceled_at is null and expires_at > now()
   for update;
  if not found then
    raise exception 'invite_invalid' using errcode = 'P0001';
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
grant execute on function public.join_business(text) to authenticated;

create function public.list_members(p_business_id uuid)
returns table (user_id uuid, display_name text, role text, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_permission(p_business_id, 'members.manage');
  return query
  select m.user_id, p.display_name, m.role, m.joined_at
  from public.business_members m
  left join public.profiles p on p.user_id = m.user_id
  where m.business_id = p_business_id and m.status = 'active'
  order by m.role = 'owner' desc, m.joined_at;
end $$;
grant execute on function public.list_members(uuid) to authenticated;

-- What they recorded stays with the business; only their access ends.
create function public.remove_member(p_business_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_permission(p_business_id, 'members.manage');
  if exists (select 1 from public.business_members where business_id = p_business_id and user_id = p_user_id and role = 'owner') then
    perform private.invalid('the owner cannot be removed');
  end if;
  update public.business_members
     set status = 'revoked', revoked_at = now(), revoked_by = auth.uid()
   where business_id = p_business_id and user_id = p_user_id and status = 'active';
end $$;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
