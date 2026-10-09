-- =============================================================================
-- Clario — core schema (businesses, roles, products, ledger, debts, audit)
-- =============================================================================
-- Principles (explained in docs/DATA_MODEL.md):
--  * Money is stored as whole minor units (kobo, cents) in bigint. Never floats.
--  * Every business-owned row carries business_id, and cross-business
--    references are made impossible with composite foreign keys.
--  * Financial history (entries) is append-only. Mistakes are corrected with a
--    reversal entry, never by editing or deleting.
--  * The app READS through row-level security. Every WRITE to business data
--    goes through a security-definer function that checks permissions on the
--    server. Hiding a button in the app is never the only protection.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Tables and functions created by this and later migrations are private
-- unless explicitly granted. Postgres lets PUBLIC execute every new function
-- by default, and a per-schema rule cannot remove that, so it is revoked
-- globally here and again explicitly at the end of this file.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Reference data
-- -----------------------------------------------------------------------------

create table public.currencies (
  code        char(3) primary key check (code ~ '^[A-Z]{3}$'),
  name        text not null,
  symbol      text not null,
  minor_units smallint not null check (minor_units between 0 and 3)
);

insert into public.currencies (code, name, symbol, minor_units) values
  ('NGN', 'Nigerian naira',     '₦',   2),
  ('USD', 'US dollar',          '$',   2),
  ('GBP', 'British pound',      '£',   2),
  ('EUR', 'Euro',               '€',   2),
  ('GHS', 'Ghanaian cedi',      'GH₵', 2),
  ('KES', 'Kenyan shilling',    'KSh', 2),
  ('ZAR', 'South African rand', 'R',   2),
  ('CAD', 'Canadian dollar',    'CA$', 2);

create table public.expense_categories (
  key        text primary key,
  label      text not null,
  sort_order smallint not null
);

insert into public.expense_categories (key, label, sort_order) values
  ('transport',   'Transportation', 1),
  ('delivery',    'Delivery',       2),
  ('packaging',   'Packaging',      3),
  ('electricity', 'Electricity',    4),
  ('internet',    'Internet & phone', 5),
  ('rent',        'Rent',           6),
  ('salaries',    'Staff salaries', 7),
  ('advertising', 'Advertising',    8),
  ('repairs',     'Repairs',        9),
  ('other',       'Other',          99);

-- -----------------------------------------------------------------------------
-- Roles and permissions
-- Roles are fixed for now; what each role may do lives in data, so the matrix
-- can change (or become per-business) without touching the policies.
-- -----------------------------------------------------------------------------

create table public.permissions (
  key         text primary key,
  description text not null
);

insert into public.permissions (key, description) values
  ('business.view',        'See the business profile'),
  ('business.manage',      'Change business settings'),
  ('members.manage',       'Invite staff, change roles, revoke access'),
  ('products.view',        'See products, prices and stock levels'),
  ('products.manage',      'Create and edit products'),
  ('products.view_cost',   'See what products cost to buy'),
  ('purchases.record',     'Record stock purchases'),
  ('purchases.view',       'See stock purchases'),
  ('stock.adjust',         'Correct stock counts'),
  ('sales.record',         'Record sales'),
  ('sales.view_all',       'See every sale (without it: only your own)'),
  ('finance.view_profit',  'See profit figures'),
  ('expenses.record',      'Record business expenses'),
  ('expenses.view',        'See business expenses'),
  ('withdrawals.record',   'Record owner withdrawals'),
  ('withdrawals.view',     'See owner withdrawals'),
  ('financing.record',     'Record incoming loans and financing'),
  ('financing.view',       'See incoming loans and financing'),
  ('debts.record',         'Record debts and debt payments'),
  ('debts.view',           'See who owes the business'),
  ('entries.reverse',      'Correct a recorded entry by reversing it'),
  ('audit.view',           'See the change history'),
  ('subscription.manage',  'Manage the Clario subscription'),
  ('ai.use',               'Ask the Clario assistant');

create table public.role_permissions (
  role       text not null check (role in ('owner', 'manager', 'staff')),
  permission text not null references public.permissions (key),
  primary key (role, permission)
);

insert into public.role_permissions (role, permission)
select 'owner', key from public.permissions;

insert into public.role_permissions (role, permission) values
  ('manager', 'business.view'),
  ('manager', 'products.view'),
  ('manager', 'products.manage'),
  ('manager', 'products.view_cost'),
  ('manager', 'purchases.record'),
  ('manager', 'purchases.view'),
  ('manager', 'stock.adjust'),
  ('manager', 'sales.record'),
  ('manager', 'sales.view_all'),
  ('manager', 'finance.view_profit'),
  ('manager', 'expenses.record'),
  ('manager', 'expenses.view'),
  ('manager', 'debts.record'),
  ('manager', 'debts.view'),
  ('manager', 'entries.reverse'),
  ('manager', 'ai.use'),
  ('staff',   'business.view'),
  ('staff',   'products.view'),
  ('staff',   'sales.record'),
  ('staff',   'debts.record'),
  ('staff',   'debts.view'),
  ('staff',   'ai.use');

-- -----------------------------------------------------------------------------
-- Shared trigger helpers
-- -----------------------------------------------------------------------------

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create function private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only; record a reversal instead', tg_table_name
    using errcode = '55000';
end $$;

-- -----------------------------------------------------------------------------
-- People and businesses
-- -----------------------------------------------------------------------------

create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(btrim(display_name)) between 1 and 80),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create table public.businesses (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 120),
  business_type text not null check (business_type in
                  ('retail', 'wholesale', 'manufacturing', 'dropshipping', 'services', 'food', 'other')),
  country_code  char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  currency_code char(3) not null references public.currencies (code),
  timezone      text not null default 'UTC',
  created_by    uuid not null references auth.users (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger businesses_touch before update on public.businesses
  for each row execute function private.touch_updated_at();

create table public.business_members (
  business_id uuid not null references public.businesses (id),
  user_id     uuid not null references auth.users (id),
  role        text not null check (role in ('owner', 'manager', 'staff')),
  status      text not null default 'active' check (status in ('active', 'revoked')),
  joined_at   timestamptz not null default now(),
  revoked_at  timestamptz,
  revoked_by  uuid references auth.users (id),
  primary key (business_id, user_id),
  check ((status = 'revoked') = (revoked_at is not null))
);

create unique index business_members_one_owner
  on public.business_members (business_id) where role = 'owner' and status = 'active';
create index business_members_user on public.business_members (user_id) where status = 'active';

-- -----------------------------------------------------------------------------
-- Permission helpers (used by policies and by every write function)
-- -----------------------------------------------------------------------------

create function private.is_member(p_business_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create function private.has_permission(p_business_id uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.business_members m
    join public.role_permissions rp on rp.role = m.role
    where m.business_id = p_business_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and rp.permission = p_permission
  );
$$;

-- Raises the same error whether the business doesn't exist or the caller
-- isn't allowed, so other businesses' existence is never revealed.
create function private.require_permission(p_business_id uuid, p_permission text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_business_id is null or not private.has_permission(p_business_id, p_permission) then
    raise exception 'permission_denied: %', p_permission using errcode = '42501';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Products
-- Buying cost lives in its own table so it can be hidden from roles that
-- shouldn't see it while the product itself stays visible.
-- -----------------------------------------------------------------------------

create table public.products (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references public.businesses (id),
  name                text not null check (char_length(btrim(name)) between 1 and 120),
  category            text check (category is null or char_length(btrim(category)) between 1 and 60),
  sku                 text check (sku is null or char_length(btrim(sku)) between 1 and 60),
  selling_price_minor bigint not null check (selling_price_minor between 0 and 1000000000000000),
  target_price_minor  bigint check (target_price_minor between 0 and 1000000000000000),
  stock_quantity      numeric(14, 3) not null default 0,
  track_stock         boolean not null default true,
  low_stock_threshold numeric(14, 3) check (low_stock_threshold >= 0),
  image_path          text check (char_length(image_path) <= 300),
  notes               text check (char_length(notes) <= 1000),
  archived_at         timestamptz,
  created_by          uuid not null references auth.users (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (business_id, id)
);

create index products_business on public.products (business_id) where archived_at is null;
create unique index products_sku_unique
  on public.products (business_id, lower(sku)) where sku is not null and archived_at is null;

create trigger products_touch before update on public.products
  for each row execute function private.touch_updated_at();

-- Weighted-average buying cost per unit. Updated by stock purchases.
create table public.product_costs (
  product_id      uuid primary key,
  business_id     uuid not null,
  unit_cost_minor bigint not null check (unit_cost_minor between 0 and 1000000000000000),
  updated_at      timestamptz not null default now(),
  foreign key (business_id, product_id) references public.products (business_id, id)
);

create trigger product_costs_touch before update on public.product_costs
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Debts (money owed TO the business). Payments are ledger entries.
-- -----------------------------------------------------------------------------

create table public.debts (
  id             uuid primary key,
  business_id    uuid not null references public.businesses (id),
  debtor_name    text not null check (char_length(btrim(debtor_name)) between 1 and 120),
  amount_minor   bigint not null check (amount_minor between 1 and 1000000000000000),
  currency_code  char(3) not null references public.currencies (code),
  reason         text check (char_length(reason) <= 300),
  incurred_on    date not null,
  due_on         date check (due_on >= incurred_on),
  notes          text check (char_length(notes) <= 1000),
  written_off_at timestamptz,
  written_off_by uuid references auth.users (id),
  created_by     uuid not null references auth.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (business_id, id)
);

create index debts_business on public.debts (business_id);

create trigger debts_touch before update on public.debts
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- The ledger: one row per thing that happened in the business.
--
-- kind               money meaning
-- sale               revenue (lines say which products, cost is snapshotted)
-- stock_purchase     money spent on inventory — NOT an operating expense
-- stock_adjustment   no money moves; corrects stock (opening stock, damage…)
-- expense            operating expense (transport, rent, …)
-- owner_withdrawal   owner takes money out — NOT an expense
-- financing_in       loan / incoming financing — NOT revenue
-- debt_payment       someone pays back money they owed
--
-- A reversal has the same kind as the entry it reverses, points to it via
-- reverses_entry_id, and carries negated amounts, so plain SUMs stay correct.
-- -----------------------------------------------------------------------------

create table public.entries (
  id                uuid primary key,  -- generated by the app so retries are safe
  business_id       uuid not null references public.businesses (id),
  kind              text not null check (kind in ('sale', 'stock_purchase', 'stock_adjustment',
                      'expense', 'owner_withdrawal', 'financing_in', 'debt_payment')),
  occurred_at       timestamptz not null,
  amount_minor      bigint not null check (abs(amount_minor) <= 1000000000000000),
  currency_code     char(3) not null references public.currencies (code),
  expense_category  text references public.expense_categories (key),
  adjustment_reason text check (adjustment_reason in
                      ('opening_stock', 'count_correction', 'damaged', 'lost', 'returned', 'other')),
  counterparty_name text check (char_length(btrim(counterparty_name)) between 1 and 120),
  debt_id           uuid,
  note              text check (char_length(note) <= 500),
  reverses_entry_id uuid unique,
  recorded_by       uuid not null references auth.users (id),
  recorded_at       timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, reverses_entry_id) references public.entries (business_id, id),
  foreign key (business_id, debt_id) references public.debts (business_id, id),
  check (reverses_entry_id is distinct from id),
  check ((reverses_entry_id is null and amount_minor >= 0)
      or (reverses_entry_id is not null and amount_minor <= 0)),
  check ((kind = 'expense') = (expense_category is not null)),
  check ((kind = 'stock_adjustment') = (adjustment_reason is not null)),
  check ((kind = 'debt_payment') = (debt_id is not null)),
  check (kind <> 'stock_adjustment' or amount_minor = 0),
  check (occurred_at <= recorded_at + interval '1 day')
);

create index entries_business_time on public.entries (business_id, occurred_at desc);
create index entries_business_kind_time on public.entries (business_id, kind, occurred_at desc);
create index entries_debt on public.entries (debt_id) where debt_id is not null;

create table public.entry_lines (
  id               uuid primary key default gen_random_uuid(),
  entry_id         uuid not null,
  business_id      uuid not null,
  product_id       uuid not null,
  quantity         numeric(14, 3) not null check (quantity <> 0),
  line_total_minor bigint not null check (abs(line_total_minor) <= 1000000000000000),
  stock_delta      numeric(14, 3) not null,
  foreign key (business_id, entry_id) references public.entries (business_id, id),
  foreign key (business_id, product_id) references public.products (business_id, id),
  check (sign(line_total_minor) * sign(quantity) >= 0)
);

create index entry_lines_entry on public.entry_lines (entry_id);
create index entry_lines_product on public.entry_lines (business_id, product_id);

-- Buying cost snapshotted at the moment of a sale or adjustment, so later
-- cost changes never rewrite past profit. Missing row = cost was unknown.
create table public.entry_line_costs (
  line_id          uuid primary key references public.entry_lines (id),
  business_id      uuid not null references public.businesses (id),
  unit_cost_minor  bigint not null check (unit_cost_minor >= 0),
  cost_total_minor bigint not null
);

create trigger entries_append_only before update or delete on public.entries
  for each row execute function private.forbid_change();
create trigger entries_no_truncate before truncate on public.entries
  for each statement execute function private.forbid_change();
create trigger entry_lines_append_only before update or delete on public.entry_lines
  for each row execute function private.forbid_change();
create trigger entry_lines_no_truncate before truncate on public.entry_lines
  for each statement execute function private.forbid_change();
create trigger entry_line_costs_append_only before update or delete on public.entry_line_costs
  for each row execute function private.forbid_change();
create trigger entry_line_costs_no_truncate before truncate on public.entry_line_costs
  for each statement execute function private.forbid_change();

-- Changing currency after money has been recorded would silently change the
-- meaning of every past amount.
create function private.lock_business_currency() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.currency_code <> old.currency_code
     and (exists (select 1 from public.entries e where e.business_id = new.id)
          or exists (select 1 from public.debts d where d.business_id = new.id)) then
    raise exception 'currency_locked: the business already has recorded money'
      using errcode = '55000';
  end if;
  return new;
end $$;

create trigger businesses_lock_currency before update of currency_code on public.businesses
  for each row execute function private.lock_business_currency();

-- -----------------------------------------------------------------------------
-- Audit log: who changed what, when. Append-only.
-- Ledger entries already record who/when and never change, so the audit log
-- covers the editable tables.
-- -----------------------------------------------------------------------------

create table public.audit_log (
  id          bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id),
  actor_id    uuid references auth.users (id),
  action      text not null check (action in ('insert', 'update', 'delete')),
  table_name  text not null,
  record_id   uuid,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);

create index audit_log_business_time on public.audit_log (business_id, created_at desc);

create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function private.forbid_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.forbid_change();

-- tg_argv[0] = column holding the business id, tg_argv[1] = column holding the record id.
create function private.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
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

create trigger businesses_audit after insert or update or delete on public.businesses
  for each row execute function private.audit_row_change('id', 'id');
create trigger business_members_audit after insert or update or delete on public.business_members
  for each row execute function private.audit_row_change('business_id', 'user_id');
create trigger products_audit after insert or update or delete on public.products
  for each row execute function private.audit_row_change('business_id', 'id');
create trigger product_costs_audit after insert or update or delete on public.product_costs
  for each row execute function private.audit_row_change('business_id', 'product_id');
create trigger debts_audit after insert or update or delete on public.debts
  for each row execute function private.audit_row_change('business_id', 'id');

-- -----------------------------------------------------------------------------
-- Read access: row-level security
-- -----------------------------------------------------------------------------

create function private.can_view_entry(p_business_id uuid, p_kind text, p_recorded_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'sale' then private.has_permission(p_business_id, 'sales.view_all')
                  or (p_recorded_by = auth.uid() and private.has_permission(p_business_id, 'sales.record'))
    when 'stock_purchase'   then private.has_permission(p_business_id, 'purchases.view')
    when 'stock_adjustment' then private.has_permission(p_business_id, 'purchases.view')
                              or private.has_permission(p_business_id, 'stock.adjust')
    when 'expense'          then private.has_permission(p_business_id, 'expenses.view')
    when 'owner_withdrawal' then private.has_permission(p_business_id, 'withdrawals.view')
    when 'financing_in'     then private.has_permission(p_business_id, 'financing.view')
    when 'debt_payment'     then private.has_permission(p_business_id, 'debts.view')
    else false
  end;
$$;

alter table public.currencies         enable row level security;
alter table public.expense_categories enable row level security;
alter table public.permissions        enable row level security;
alter table public.role_permissions   enable row level security;
alter table public.profiles           enable row level security;
alter table public.businesses         enable row level security;
alter table public.business_members   enable row level security;
alter table public.products           enable row level security;
alter table public.product_costs      enable row level security;
alter table public.debts              enable row level security;
alter table public.entries            enable row level security;
alter table public.entry_lines        enable row level security;
alter table public.entry_line_costs   enable row level security;
alter table public.audit_log          enable row level security;

revoke all on all tables in schema public from anon, authenticated;

grant select on public.currencies, public.expense_categories, public.permissions,
  public.role_permissions to authenticated;
grant select on public.profiles, public.businesses, public.business_members, public.products,
  public.product_costs, public.debts, public.entries, public.entry_lines,
  public.entry_line_costs, public.audit_log to authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy "reference data is readable" on public.currencies
  for select to authenticated using (true);
create policy "reference data is readable" on public.expense_categories
  for select to authenticated using (true);
create policy "reference data is readable" on public.permissions
  for select to authenticated using (true);
create policy "reference data is readable" on public.role_permissions
  for select to authenticated using (true);

create policy "see own profile and co-members" on public.profiles
  for select to authenticated using (
    user_id = auth.uid()
    or exists (
      select 1
      from public.business_members me
      join public.business_members them on them.business_id = me.business_id
      where me.user_id = auth.uid() and me.status = 'active'
        and them.user_id = profiles.user_id
    )
  );
create policy "edit own profile" on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "members see their business" on public.businesses
  for select to authenticated using (private.is_member(id));

create policy "members see co-members" on public.business_members
  for select to authenticated using (private.is_member(business_id));

create policy "products.view" on public.products
  for select to authenticated using (private.has_permission(business_id, 'products.view'));

create policy "products.view_cost" on public.product_costs
  for select to authenticated using (private.has_permission(business_id, 'products.view_cost'));

create policy "debts.view" on public.debts
  for select to authenticated using (private.has_permission(business_id, 'debts.view'));

create policy "entries by kind" on public.entries
  for select to authenticated using (private.can_view_entry(business_id, kind, recorded_by));

create policy "lines of visible entries" on public.entry_lines
  for select to authenticated using (
    exists (select 1 from public.entries e where e.id = entry_lines.entry_id)
  );

create policy "costs need profit permission" on public.entry_line_costs
  for select to authenticated using (
    private.has_permission(business_id, 'finance.view_profit')
    and exists (select 1 from public.entry_lines l where l.id = entry_line_costs.line_id)
  );

create policy "audit.view" on public.audit_log
  for select to authenticated using (private.has_permission(business_id, 'audit.view'));

-- Outstanding balance per debt. security_invoker: the caller's own row-level
-- security applies to both debts and payments.
create view public.debt_balances with (security_invoker = true) as
select
  d.id as debt_id,
  d.business_id,
  d.debtor_name,
  d.amount_minor,
  coalesce(sum(e.amount_minor), 0)::bigint as paid_minor,
  (d.amount_minor - coalesce(sum(e.amount_minor), 0))::bigint as balance_minor,
  d.due_on,
  case
    when d.written_off_at is not null then 'written_off'
    when d.amount_minor - coalesce(sum(e.amount_minor), 0) <= 0 then 'settled'
    when d.due_on < current_date then 'overdue'
    else 'open'
  end as status
from public.debts d
left join public.entries e
  on e.debt_id = d.id and e.business_id = d.business_id and e.kind = 'debt_payment'
group by d.id;

grant select on public.debt_balances to authenticated;

-- -----------------------------------------------------------------------------
-- Write functions (the only way the app changes business data)
-- -----------------------------------------------------------------------------

create function private.invalid(p_message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception 'invalid_input: %', p_message using errcode = '22023';
end $$;

create function private.check_occurred_at(p_occurred_at timestamptz) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_occurred_at is null
     or p_occurred_at > now() + interval '1 day'
     or p_occurred_at < timestamptz '2000-01-01' then
    perform private.invalid('date is missing or out of range');
  end if;
end $$;

create function private.business_currency(p_business_id uuid) returns char(3)
language sql stable set search_path = '' as $$
  select currency_code from public.businesses where id = p_business_id;
$$;

-- True when this exact request was already applied (safe retry after a lost
-- response); raises if the id is taken by something else.
create function private.entry_already_recorded(p_entry_id uuid, p_business_id uuid, p_kind text)
returns boolean language plpgsql set search_path = '' as $$
declare
  v record;
begin
  if p_entry_id is null then
    perform private.invalid('entry id is required');
  end if;
  select business_id, kind, recorded_by into v from public.entries where id = p_entry_id;
  if not found then
    return false;
  end if;
  if v.business_id = p_business_id and v.kind = p_kind and v.recorded_by = auth.uid() then
    return true;
  end if;
  raise exception 'entry_id_conflict' using errcode = '23505';
end $$;

-- Parses [{product_id, quantity, total_minor}] and rejects anything malformed.
create function private.parse_lines(p_lines jsonb, p_signed_quantity boolean default false)
returns table (product_id uuid, quantity numeric, total_minor bigint)
language plpgsql immutable set search_path = '' as $$
declare
  v_line jsonb;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) not between 1 and 100 then
    perform private.invalid('between 1 and 100 items are required');
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    begin
      product_id  := (v_line ->> 'product_id')::uuid;
      quantity    := (v_line ->> 'quantity')::numeric;
      total_minor := coalesce((v_line ->> 'total_minor')::bigint, 0);
    exception when others then
      perform private.invalid('an item is malformed');
    end;

    if product_id is null or quantity is null then
      perform private.invalid('each item needs a product and a quantity');
    end if;
    if quantity = 0 or (not p_signed_quantity and quantity < 0)
       or quantity <> round(quantity, 3) or abs(quantity) >= 100000000000 then
      perform private.invalid('quantity is not valid');
    end if;
    if total_minor not between 0 and 1000000000000000 then
      perform private.invalid('amount is not valid');
    end if;
    return next;
  end loop;

  if (select count(*) <> count(distinct l.product_id)
      from jsonb_array_elements(p_lines) j,
           lateral (select (j.value ->> 'product_id')::uuid as product_id) l) then
    perform private.invalid('a product appears more than once');
  end if;
end $$;

-- Locks the products in a fixed order (prevents deadlocks between two
-- devices selling the same items) and checks they belong to the business.
create function private.lock_products(p_business_id uuid, p_product_ids uuid[]) returns void
language plpgsql set search_path = '' as $$
declare
  v_found int;
begin
  select count(*) into v_found from (
    select p.id from public.products p
    where p.business_id = p_business_id
      and p.archived_at is null
      and p.id = any (p_product_ids)
    order by p.id
    for update
  ) locked;
  if v_found <> cardinality(p_product_ids) then
    raise exception 'product_not_found' using errcode = 'P0002';
  end if;
end $$;

-- ---------------------------------------------------------------- businesses

create function public.create_business(
  p_name text,
  p_business_type text,
  p_country_code text,
  p_currency_code text,
  p_timezone text default 'UTC'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    perform private.invalid('unknown timezone');
  end if;

  insert into public.businesses (name, business_type, country_code, currency_code, timezone, created_by)
  values (btrim(p_name), p_business_type, upper(p_country_code), upper(p_currency_code), p_timezone, auth.uid())
  returning id into v_id;

  insert into public.business_members (business_id, user_id, role)
  values (v_id, auth.uid(), 'owner');

  return v_id;
end $$;

-- ------------------------------------------------------------------ products

create function private.insert_stock_adjustment(
  p_entry_id uuid,
  p_business_id uuid,
  p_lines jsonb,
  p_reason text,
  p_occurred_at timestamptz,
  p_note text
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_line record;
  v_line_id uuid;
  v_cost bigint;
begin
  perform private.check_occurred_at(p_occurred_at);
  perform private.lock_products(p_business_id,
    array(select product_id from private.parse_lines(p_lines, true)));

  insert into public.entries (id, business_id, kind, occurred_at, amount_minor, currency_code,
                              adjustment_reason, note, recorded_by)
  values (p_entry_id, p_business_id, 'stock_adjustment', p_occurred_at, 0,
          private.business_currency(p_business_id), p_reason, p_note, auth.uid());

  for v_line in select * from private.parse_lines(p_lines, true) loop
    insert into public.entry_lines (entry_id, business_id, product_id, quantity, line_total_minor, stock_delta)
    values (p_entry_id, p_business_id, v_line.product_id, v_line.quantity, 0, v_line.quantity)
    returning id into v_line_id;

    select unit_cost_minor into v_cost from public.product_costs where product_id = v_line.product_id;
    if v_cost is not null then
      insert into public.entry_line_costs (line_id, business_id, unit_cost_minor, cost_total_minor)
      values (v_line_id, p_business_id, v_cost, round(v_cost * v_line.quantity)::bigint);
    end if;

    update public.products set stock_quantity = stock_quantity + v_line.quantity
    where id = v_line.product_id;
  end loop;

  return p_entry_id;
end $$;

create function public.create_product(
  p_business_id uuid,
  p_product_id uuid,
  p_name text,
  p_selling_price_minor bigint,
  p_unit_cost_minor bigint default null,
  p_opening_quantity numeric default 0,
  p_category text default null,
  p_sku text default null,
  p_target_price_minor bigint default null,
  p_track_stock boolean default true,
  p_low_stock_threshold numeric default null,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_permission(p_business_id, 'products.manage');
  if p_unit_cost_minor is not null then
    perform private.require_permission(p_business_id, 'products.view_cost');
  end if;
  if p_product_id is null then
    perform private.invalid('product id is required');
  end if;
  if exists (select 1 from public.products where id = p_product_id) then
    if exists (select 1 from public.products where id = p_product_id and business_id = p_business_id) then
      return p_product_id;  -- safe retry
    end if;
    raise exception 'product_id_conflict' using errcode = '23505';
  end if;
  if coalesce(p_opening_quantity, 0) < 0 then
    perform private.invalid('opening quantity cannot be negative');
  end if;

  insert into public.products (id, business_id, name, category, sku, selling_price_minor,
                               target_price_minor, track_stock, low_stock_threshold, notes, created_by)
  values (p_product_id, p_business_id, btrim(p_name), nullif(btrim(p_category), ''),
          nullif(btrim(p_sku), ''), p_selling_price_minor, p_target_price_minor,
          coalesce(p_track_stock, true), p_low_stock_threshold, p_notes, auth.uid());

  if p_unit_cost_minor is not null then
    insert into public.product_costs (product_id, business_id, unit_cost_minor)
    values (p_product_id, p_business_id, p_unit_cost_minor);
  end if;

  if coalesce(p_opening_quantity, 0) > 0 then
    perform private.insert_stock_adjustment(
      gen_random_uuid(), p_business_id,
      jsonb_build_array(jsonb_build_object('product_id', p_product_id, 'quantity', p_opening_quantity)),
      'opening_stock', now(), null);
  end if;

  return p_product_id;
end $$;

-- --------------------------------------------------------------------- sales

-- p_lines: [{product_id, quantity, total_minor}] where total_minor is what the
-- customer actually paid for that line (not the list price).
create function public.record_sale(
  p_entry_id uuid,
  p_business_id uuid,
  p_lines jsonb,
  p_occurred_at timestamptz default now(),
  p_customer_name text default null,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_line record;
  v_line_id uuid;
  v_cost bigint;
  v_track boolean;
begin
  perform private.require_permission(p_business_id, 'sales.record');
  if private.entry_already_recorded(p_entry_id, p_business_id, 'sale') then
    return p_entry_id;
  end if;
  perform private.check_occurred_at(p_occurred_at);
  perform private.lock_products(p_business_id, array(select product_id from private.parse_lines(p_lines)));

  insert into public.entries (id, business_id, kind, occurred_at, amount_minor, currency_code,
                              counterparty_name, note, recorded_by)
  values (p_entry_id, p_business_id, 'sale', p_occurred_at,
          (select sum(total_minor) from private.parse_lines(p_lines)),
          private.business_currency(p_business_id),
          nullif(btrim(p_customer_name), ''), p_note, auth.uid());

  for v_line in select * from private.parse_lines(p_lines) loop
    select track_stock into v_track from public.products where id = v_line.product_id;

    insert into public.entry_lines (entry_id, business_id, product_id, quantity, line_total_minor, stock_delta)
    values (p_entry_id, p_business_id, v_line.product_id, v_line.quantity, v_line.total_minor,
            case when v_track then -v_line.quantity else 0 end)
    returning id into v_line_id;

    select unit_cost_minor into v_cost from public.product_costs where product_id = v_line.product_id;
    if v_cost is not null then
      insert into public.entry_line_costs (line_id, business_id, unit_cost_minor, cost_total_minor)
      values (v_line_id, p_business_id, v_cost, round(v_cost * v_line.quantity)::bigint);
    end if;

    if v_track then
      update public.products set stock_quantity = stock_quantity - v_line.quantity
      where id = v_line.product_id;
    end if;
  end loop;

  return p_entry_id;
end $$;

-- ----------------------------------------------------------- stock purchases

-- p_lines: [{product_id, quantity, total_minor}] where total_minor is what the
-- business paid for that line. Updates the weighted-average unit cost.
create function public.record_stock_purchase(
  p_entry_id uuid,
  p_business_id uuid,
  p_lines jsonb,
  p_occurred_at timestamptz default now(),
  p_supplier_name text default null,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_line record;
  v_on_hand numeric;
  v_avg bigint;
begin
  perform private.require_permission(p_business_id, 'purchases.record');
  if private.entry_already_recorded(p_entry_id, p_business_id, 'stock_purchase') then
    return p_entry_id;
  end if;
  perform private.check_occurred_at(p_occurred_at);
  perform private.lock_products(p_business_id, array(select product_id from private.parse_lines(p_lines)));

  insert into public.entries (id, business_id, kind, occurred_at, amount_minor, currency_code,
                              counterparty_name, note, recorded_by)
  values (p_entry_id, p_business_id, 'stock_purchase', p_occurred_at,
          (select sum(total_minor) from private.parse_lines(p_lines)),
          private.business_currency(p_business_id),
          nullif(btrim(p_supplier_name), ''), p_note, auth.uid());

  for v_line in select * from private.parse_lines(p_lines) loop
    insert into public.entry_lines (entry_id, business_id, product_id, quantity, line_total_minor, stock_delta)
    values (p_entry_id, p_business_id, v_line.product_id, v_line.quantity, v_line.total_minor, v_line.quantity);

    select greatest(p.stock_quantity, 0), c.unit_cost_minor into v_on_hand, v_avg
    from public.products p left join public.product_costs c on c.product_id = p.id
    where p.id = v_line.product_id;

    if v_avg is null or v_on_hand = 0 then
      v_avg := round(v_line.total_minor / v_line.quantity);
    else
      v_avg := round((v_avg * v_on_hand + v_line.total_minor) / (v_on_hand + v_line.quantity));
    end if;

    insert into public.product_costs (product_id, business_id, unit_cost_minor)
    values (v_line.product_id, p_business_id, v_avg)
    on conflict (product_id) do update set unit_cost_minor = excluded.unit_cost_minor;

    update public.products set stock_quantity = stock_quantity + v_line.quantity
    where id = v_line.product_id;
  end loop;

  return p_entry_id;
end $$;

-- p_lines: [{product_id, quantity}] where quantity is the signed change.
create function public.record_stock_adjustment(
  p_entry_id uuid,
  p_business_id uuid,
  p_lines jsonb,
  p_reason text,
  p_occurred_at timestamptz default now(),
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_permission(p_business_id, 'stock.adjust');
  if private.entry_already_recorded(p_entry_id, p_business_id, 'stock_adjustment') then
    return p_entry_id;
  end if;
  return private.insert_stock_adjustment(p_entry_id, p_business_id, p_lines, p_reason, p_occurred_at, p_note);
end $$;

-- ------------------------------------- expenses, withdrawals, incoming money

create function public.record_money_entry(
  p_entry_id uuid,
  p_business_id uuid,
  p_kind text,
  p_amount_minor bigint,
  p_occurred_at timestamptz default now(),
  p_expense_category text default null,
  p_counterparty_name text default null,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_permission(p_business_id, case p_kind
    when 'expense'          then 'expenses.record'
    when 'owner_withdrawal' then 'withdrawals.record'
    when 'financing_in'     then 'financing.record'
  end);
  if private.entry_already_recorded(p_entry_id, p_business_id, p_kind) then
    return p_entry_id;
  end if;
  perform private.check_occurred_at(p_occurred_at);
  if p_amount_minor is null or p_amount_minor not between 1 and 1000000000000000 then
    perform private.invalid('amount must be greater than zero');
  end if;

  insert into public.entries (id, business_id, kind, occurred_at, amount_minor, currency_code,
                              expense_category, counterparty_name, note, recorded_by)
  values (p_entry_id, p_business_id, p_kind, p_occurred_at, p_amount_minor,
          private.business_currency(p_business_id),
          case when p_kind = 'expense' then coalesce(p_expense_category, 'other') end,
          nullif(btrim(p_counterparty_name), ''), p_note, auth.uid());

  return p_entry_id;
end $$;

-- --------------------------------------------------------------------- debts

create function public.create_debt(
  p_debt_id uuid,
  p_business_id uuid,
  p_debtor_name text,
  p_amount_minor bigint,
  p_incurred_on date default current_date,
  p_due_on date default null,
  p_reason text default null,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_permission(p_business_id, 'debts.record');
  if p_debt_id is null then
    perform private.invalid('debt id is required');
  end if;
  if exists (select 1 from public.debts where id = p_debt_id) then
    if exists (select 1 from public.debts where id = p_debt_id and business_id = p_business_id) then
      return p_debt_id;
    end if;
    raise exception 'debt_id_conflict' using errcode = '23505';
  end if;

  insert into public.debts (id, business_id, debtor_name, amount_minor, currency_code, reason,
                            incurred_on, due_on, notes, created_by)
  values (p_debt_id, p_business_id, btrim(p_debtor_name), p_amount_minor,
          private.business_currency(p_business_id), p_reason, p_incurred_on, p_due_on, p_notes, auth.uid());

  return p_debt_id;
end $$;

create function public.record_debt_payment(
  p_entry_id uuid,
  p_debt_id uuid,
  p_amount_minor bigint,
  p_occurred_at timestamptz default now(),
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_debt record;
  v_paid bigint;
begin
  select * into v_debt from public.debts where id = p_debt_id for update;
  perform private.require_permission(v_debt.business_id, 'debts.record');
  if private.entry_already_recorded(p_entry_id, v_debt.business_id, 'debt_payment') then
    return p_entry_id;
  end if;
  perform private.check_occurred_at(p_occurred_at);
  if v_debt.written_off_at is not null then
    perform private.invalid('this debt was written off');
  end if;

  select coalesce(sum(amount_minor), 0) into v_paid
  from public.entries where debt_id = p_debt_id and kind = 'debt_payment';

  if p_amount_minor is null or p_amount_minor < 1 or p_amount_minor > v_debt.amount_minor - v_paid then
    perform private.invalid('payment must be more than zero and not more than what is owed');
  end if;

  insert into public.entries (id, business_id, kind, occurred_at, amount_minor, currency_code,
                              counterparty_name, debt_id, note, recorded_by)
  values (p_entry_id, v_debt.business_id, 'debt_payment', p_occurred_at, p_amount_minor,
          v_debt.currency_code, v_debt.debtor_name, p_debt_id, p_note, auth.uid());

  return p_entry_id;
end $$;

-- ---------------------------------------------------------------- reversals

create function public.reverse_entry(
  p_reversal_id uuid,
  p_entry_id uuid,
  p_reason text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_orig public.entries;
  v_line record;
  v_new_line_id uuid;
  v_on_hand numeric;
  v_avg bigint;
begin
  select * into v_orig from public.entries where id = p_entry_id;
  perform private.require_permission(v_orig.business_id, 'entries.reverse');
  perform private.require_permission(v_orig.business_id, case v_orig.kind
    when 'sale'             then 'sales.record'
    when 'stock_purchase'   then 'purchases.record'
    when 'stock_adjustment' then 'stock.adjust'
    when 'expense'          then 'expenses.record'
    when 'owner_withdrawal' then 'withdrawals.record'
    when 'financing_in'     then 'financing.record'
    when 'debt_payment'     then 'debts.record'
  end);
  if private.entry_already_recorded(p_reversal_id, v_orig.business_id, v_orig.kind) then
    return p_reversal_id;
  end if;
  if v_orig.reverses_entry_id is not null then
    perform private.invalid('a reversal cannot itself be reversed');
  end if;
  if exists (select 1 from public.entries where reverses_entry_id = p_entry_id) then
    perform private.invalid('this entry has already been reversed');
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 300 then
    perform private.invalid('a reason is required');
  end if;

  perform private.lock_products(v_orig.business_id,
    array(select distinct product_id from public.entry_lines where entry_id = p_entry_id));

  -- Same date as the original, so the mistake disappears from that period's figures.
  insert into public.entries (id, business_id, kind, occurred_at, amount_minor, currency_code,
                              expense_category, adjustment_reason, counterparty_name, debt_id,
                              note, reverses_entry_id, recorded_by)
  values (p_reversal_id, v_orig.business_id, v_orig.kind, v_orig.occurred_at, -v_orig.amount_minor,
          v_orig.currency_code, v_orig.expense_category, v_orig.adjustment_reason,
          v_orig.counterparty_name, v_orig.debt_id, btrim(p_reason), p_entry_id, auth.uid());

  for v_line in
    select l.*, c.unit_cost_minor, c.cost_total_minor
    from public.entry_lines l left join public.entry_line_costs c on c.line_id = l.id
    where l.entry_id = p_entry_id
  loop
    insert into public.entry_lines (entry_id, business_id, product_id, quantity, line_total_minor, stock_delta)
    values (p_reversal_id, v_orig.business_id, v_line.product_id, -v_line.quantity,
            -v_line.line_total_minor, -v_line.stock_delta)
    returning id into v_new_line_id;

    if v_line.unit_cost_minor is not null then
      insert into public.entry_line_costs (line_id, business_id, unit_cost_minor, cost_total_minor)
      values (v_new_line_id, v_orig.business_id, v_line.unit_cost_minor, -v_line.cost_total_minor);
    end if;

    -- Undo this purchase's effect on the average cost where that's still meaningful.
    if v_orig.kind = 'stock_purchase' then
      select greatest(p.stock_quantity, 0), c.unit_cost_minor into v_on_hand, v_avg
      from public.products p join public.product_costs c on c.product_id = p.id
      where p.id = v_line.product_id;
      if v_on_hand - v_line.quantity > 0
         and v_avg * v_on_hand - v_line.line_total_minor >= 0 then
        update public.product_costs
        set unit_cost_minor = round((v_avg * v_on_hand - v_line.line_total_minor) / (v_on_hand - v_line.quantity))
        where product_id = v_line.product_id;
      end if;
    end if;

    update public.products set stock_quantity = stock_quantity - v_line.stock_delta
    where id = v_line.product_id;
  end loop;

  return p_reversal_id;
end $$;

-- -------------------------------------------------------------- read models

-- Totals for a period. Each figure is null when the caller isn't allowed to
-- see it, so the same function is safe to use for staff and for the assistant.
create function public.period_summary(
  p_business_id uuid,
  p_from timestamptz,
  p_to timestamptz
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_sales bool := private.has_permission(p_business_id, 'sales.view_all');
  v_profit bool := private.has_permission(p_business_id, 'finance.view_profit');
  v_expenses bool := private.has_permission(p_business_id, 'expenses.view');
  t record;
  s record;
begin
  perform private.require_permission(p_business_id, 'business.view');
  if p_from is null or p_to is null or p_from >= p_to then
    perform private.invalid('period is not valid');
  end if;

  select
    coalesce(sum(amount_minor) filter (where kind = 'sale'), 0)             as revenue,
    coalesce(sum(amount_minor) filter (where kind = 'expense'), 0)          as expenses,
    coalesce(sum(amount_minor) filter (where kind = 'owner_withdrawal'), 0) as withdrawals,
    coalesce(sum(amount_minor) filter (where kind = 'financing_in'), 0)     as financing,
    coalesce(sum(amount_minor) filter (where kind = 'debt_payment'), 0)     as debt_payments,
    coalesce(sum(amount_minor) filter (where kind = 'stock_purchase'), 0)   as purchases
  into t
  from public.entries
  where business_id = p_business_id and occurred_at >= p_from and occurred_at < p_to;

  select
    coalesce(sum(l.line_total_minor) filter (where c.line_id is not null), 0) as costed_revenue,
    coalesce(sum(c.cost_total_minor), 0)                                     as cost_of_goods,
    (count(*) filter (where c.line_id is null and l.quantity > 0)
     - count(*) filter (where c.line_id is null and l.quantity < 0))         as lines_missing_cost
  into s
  from public.entries e
  join public.entry_lines l on l.entry_id = e.id
  left join public.entry_line_costs c on c.line_id = l.id
  where e.business_id = p_business_id and e.kind = 'sale'
    and e.occurred_at >= p_from and e.occurred_at < p_to;

  return jsonb_build_object(
    'currency_code',            private.business_currency(p_business_id),
    'revenue_minor',            case when v_sales then t.revenue end,
    'cost_of_goods_sold_minor', case when v_sales and v_profit then s.cost_of_goods end,
    'gross_profit_minor',       case when v_sales and v_profit then s.costed_revenue - s.cost_of_goods end,
    'sale_lines_missing_cost',  case when v_sales and v_profit then s.lines_missing_cost end,
    'expenses_minor',           case when v_expenses then t.expenses end,
    'net_profit_minor',         case when v_sales and v_profit and v_expenses
                                  then s.costed_revenue - s.cost_of_goods - t.expenses end,
    'owner_withdrawals_minor',  case when private.has_permission(p_business_id, 'withdrawals.view') then t.withdrawals end,
    'financing_in_minor',       case when private.has_permission(p_business_id, 'financing.view') then t.financing end,
    'debt_payments_minor',      case when private.has_permission(p_business_id, 'debts.view') then t.debt_payments end,
    'stock_purchases_minor',    case when private.has_permission(p_business_id, 'purchases.view') then t.purchases end
  );
end $$;

-- Only signed-in users may call the API functions; nobody calls helpers directly
-- except the three that row-level security needs.
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_member(uuid) to authenticated;
grant execute on function private.has_permission(uuid, text) to authenticated;
grant execute on function private.can_view_entry(uuid, text, uuid) to authenticated;

grant execute on function
  public.create_business(text, text, text, text, text),
  public.create_product(uuid, uuid, text, bigint, bigint, numeric, text, text, bigint, boolean, numeric, text),
  public.record_sale(uuid, uuid, jsonb, timestamptz, text, text),
  public.record_stock_purchase(uuid, uuid, jsonb, timestamptz, text, text),
  public.record_stock_adjustment(uuid, uuid, jsonb, text, timestamptz, text),
  public.record_money_entry(uuid, uuid, text, bigint, timestamptz, text, text, text),
  public.create_debt(uuid, uuid, text, bigint, date, date, text, text),
  public.record_debt_payment(uuid, uuid, bigint, timestamptz, text),
  public.reverse_entry(uuid, uuid, text),
  public.period_summary(uuid, timestamptz, timestamptz)
to authenticated;
