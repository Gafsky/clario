-- Clario Plus.
--
-- Every business gets 3 free months with every feature, counted from when its
-- owner's first business was created. After that, these need Clario Plus:
-- Ask Clario (AI), reports and charts, more than one business, and staff
-- accounts. Recording sales, stock, expenses and debts, today's figures and all
-- past records stay free forever: nobody is locked out of their own records.
--
-- Plus status is decided here, in the database, never by the app: users can
-- only read it. Subscriptions are written only by the system (store and web
-- payment hooks, or an administrator).

alter table public.businesses add column free_until timestamptz;
update public.businesses set free_until = created_at + interval '3 months';
alter table public.businesses
  alter column free_until set not null,
  alter column free_until set default now() + interval '3 months';

create table public.subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references public.businesses (id) on delete cascade,
  source             text not null check (source in ('app_store', 'play_store', 'web', 'grant')),
  status             text not null check (status in ('active', 'cancelled', 'expired')),
  current_period_end timestamptz not null,
  external_ref       text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index subscriptions_business on public.subscriptions (business_id);
alter table public.subscriptions enable row level security;
create policy "members see their subscription" on public.subscriptions
  for select to authenticated using (private.has_permission(business_id, 'business.view'));
grant select on public.subscriptions to authenticated;
create trigger subscriptions_touch before update on public.subscriptions
  for each row execute function private.touch_updated_at();

-- Prices, kept here so they can change without an app update. 'app' is the
-- in-app (store) price, 'web' the cheaper price on Clario's website.
create table public.plan_prices (
  plan          text not null check (plan = 'plus'),
  channel       text not null check (channel in ('app', 'web')),
  currency_code char(3) not null references public.currencies (code),
  amount_minor  bigint not null check (amount_minor > 0),
  primary key (plan, channel, currency_code)
);
alter table public.plan_prices enable row level security;
create policy "anyone signed in sees prices" on public.plan_prices for select to authenticated using (true);
grant select on public.plan_prices to authenticated;
insert into public.plan_prices (plan, channel, currency_code, amount_minor) values
  ('plus', 'app', 'NGN', 100000), ('plus', 'web', 'NGN', 80000),
  ('plus', 'app', 'USD', 150),    ('plus', 'web', 'USD', 120);

-- Plus-level access: inside the free period, or a paid period not yet over
-- (a cancelled subscription keeps working until the end of what was paid).
create function private.has_plus(p_business_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses where id = p_business_id and free_until > now())
      or exists (select 1 from public.subscriptions
                 where business_id = p_business_id and status in ('active', 'cancelled') and current_period_end > now())
$$;

create function private.require_plus(p_business_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_plus(p_business_id) then
    raise exception 'plus_required' using errcode = 'P0001';
  end if;
end $$;

revoke all on function private.has_plus(uuid) from public, anon;
revoke all on function private.require_plus(uuid) from public, anon;
grant execute on function private.has_plus(uuid) to authenticated;
grant execute on function private.require_plus(uuid) to authenticated;

-- What the app shows: the plan, how long the free period has left, and prices
-- in the business's currency (US dollars where there is no local price).
create function public.plan_status(p_business_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_business public.businesses;
  v_plus_until timestamptz;
  v_currency text;
begin
  perform private.require_permission(p_business_id, 'business.view');
  select * into v_business from public.businesses where id = p_business_id;
  select max(current_period_end) into v_plus_until from public.subscriptions
    where business_id = p_business_id and status in ('active', 'cancelled') and current_period_end > now();
  v_currency := case when exists (select 1 from public.plan_prices where currency_code = v_business.currency_code)
                     then v_business.currency_code else 'USD' end;
  return jsonb_build_object(
    'state', case when v_plus_until is not null then 'plus'
                  when v_business.free_until > now() then 'free_period'
                  else 'free' end,
    'free_until', v_business.free_until,
    'free_days_left', greatest(0, ceil(extract(epoch from (v_business.free_until - now())) / 86400))::int,
    'plus_until', v_plus_until,
    'currency_code', v_currency,
    'price_app_minor', (select amount_minor from public.plan_prices where plan = 'plus' and channel = 'app' and currency_code = v_currency),
    'price_web_minor', (select amount_minor from public.plan_prices where plan = 'plus' and channel = 'web' and currency_code = v_currency)
  );
end $$;
revoke all on function public.plan_status(uuid) from public, anon;
grant execute on function public.plan_status(uuid) to authenticated;

-- Staff accounts are a Plus feature: adding a non-owner member needs Plus.
-- (People already added stay; their access is still checked by their role.)
create function private.members_need_plus() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role <> 'owner' and not private.has_plus(new.business_id) then
    raise exception 'plus_required: staff accounts' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger business_members_need_plus before insert on public.business_members
  for each row execute function private.members_need_plus();

-- More than one business needs Plus; a new business shares the free period.
create or replace function public.create_business(
  p_business_id uuid,
  p_name text,
  p_business_type text,
  p_country_code text,
  p_currency_code text,
  p_timezone text default 'UTC'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_free_until timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_business_id is null then
    perform private.invalid('business id is required');
  end if;
  if exists (select 1 from public.businesses where id = p_business_id) then
    if exists (select 1 from public.businesses where id = p_business_id and created_by = auth.uid()) then
      return p_business_id; -- safe retry
    end if;
    raise exception 'business_id_conflict' using errcode = '23505';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    perform private.invalid('business name must be 1 to 120 characters');
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    perform private.invalid('unknown timezone');
  end if;

  -- More than one business is a Clario Plus feature, and a new business shares
  -- the owner's original free period (creating businesses never restarts it).
  select min(free_until) into v_free_until from public.businesses where created_by = auth.uid();
  if v_free_until is not null and not exists (
    select 1 from public.businesses b where b.created_by = auth.uid() and private.has_plus(b.id)
  ) then
    raise exception 'plus_required: more than one business' using errcode = 'P0001';
  end if;

  insert into public.businesses (id, name, business_type, country_code, currency_code, timezone, created_by, free_until)
  values (p_business_id, btrim(p_name), p_business_type, upper(p_country_code), upper(p_currency_code), p_timezone, auth.uid(),
          coalesce(v_free_until, now() + interval '3 months'));

  insert into public.business_members (business_id, user_id, role)
  values (p_business_id, auth.uid(), 'owner');

  return p_business_id;
end $$;

-- Reports and the AI's lookups need Plus (after the usual permission checks,
-- so a staff member is still told "not allowed" first).
create or replace function public.top_products(
  p_business_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_by text default 'revenue',
  p_limit int default 5
)
returns table (product_id uuid, product_name text, quantity numeric, revenue_minor bigint, profit_minor bigint, lines_missing_cost bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_profit boolean := private.has_permission(p_business_id, 'finance.view_profit');
begin
  perform private.require_permission(p_business_id, 'sales.view_all');
  perform private.require_plus(p_business_id);
  if p_by not in ('revenue', 'profit', 'quantity') then
    perform private.invalid('rank by revenue, profit or quantity');
  end if;
  if p_by = 'profit' then
    perform private.require_permission(p_business_id, 'finance.view_profit');
  end if;
  if p_from is null or p_to is null or p_from >= p_to then
    perform private.invalid('period is not valid');
  end if;

  return query
  with lines as (
    select l.product_id as pid, l.quantity as qty, l.line_total_minor as total, c.cost_total_minor as cost
    from public.entries e
    join public.entry_lines l on l.entry_id = e.id
    left join public.entry_line_costs c on c.line_id = l.id
    where e.business_id = p_business_id and e.kind = 'sale'
      and e.occurred_at >= p_from and e.occurred_at < p_to
  ),
  per_product as (
    select
      x.pid,
      sum(x.qty) as qty,
      sum(x.total)::bigint as revenue,
      (coalesce(sum(x.total) filter (where x.cost is not null), 0) - coalesce(sum(x.cost), 0))::bigint as profit,
      (count(*) filter (where x.cost is null and x.qty > 0) - count(*) filter (where x.cost is null and x.qty < 0))::bigint as missing
    from lines x
    group by x.pid
    having sum(x.qty) <> 0
  )
  select pp.pid, p.name, pp.qty, pp.revenue, case when v_profit then pp.profit end, pp.missing
  from per_product pp
  join public.products p on p.id = pp.pid
  order by
    case p_by when 'quantity' then pp.qty when 'profit' then pp.profit::numeric else pp.revenue::numeric end desc,
    p.name
  limit least(greatest(coalesce(p_limit, 5), 1), 50);
end $$;

create or replace function public.daily_series(
  p_business_id uuid,
  p_days int default 7,
  p_timezone text default null,
  p_now timestamptz default now()
)
returns table (day date, revenue_minor bigint, profit_minor bigint, expenses_minor bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_tz text;
  v_today date;
begin
  perform private.require_permission(p_business_id, 'business.view');
  perform private.require_plus(p_business_id);
  if p_days is null or p_days not between 1 and 92 then
    perform private.invalid('days must be between 1 and 92');
  end if;
  if p_timezone is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    v_tz := p_timezone;
  else
    select timezone into v_tz from public.businesses where id = p_business_id;
  end if;
  v_today := (p_now at time zone v_tz)::date;

  return query
  select
    d::date,
    (s ->> 'revenue_minor')::bigint,
    (s ->> 'net_profit_minor')::bigint,
    (s ->> 'expenses_minor')::bigint
  from generate_series(v_today - (p_days - 1), v_today, interval '1 day') as d,
  lateral (
    select public.period_summary(
      p_business_id,
      (d::date)::timestamp at time zone v_tz,
      (d::date + 1)::timestamp at time zone v_tz
    ) as s
  ) summary
  order by d;
end $$;

create or replace function public.restock_suggestions(
  p_business_id uuid,
  p_days int default 14,
  p_limit int default 10,
  p_now timestamptz default now()
)
returns table (product_id uuid, product_name text, stock numeric, sold numeric, per_day numeric, days_left numeric, low_stock_threshold numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_permission(p_business_id, 'products.view');
  perform private.require_plus(p_business_id);
  perform private.require_permission(p_business_id, 'sales.view_all');
  if p_days is null or p_days not between 1 and 92 then
    perform private.invalid('days must be between 1 and 92');
  end if;

  return query
  with sold as (
    select l.product_id as pid, sum(-l.stock_delta) as qty
    from public.entries e
    join public.entry_lines l on l.entry_id = e.id
    where e.business_id = p_business_id and e.kind = 'sale'
      and e.occurred_at >= p_now - make_interval(days => p_days) and e.occurred_at < p_now
    group by l.product_id
  )
  select
    p.id,
    p.name,
    p.stock_quantity,
    coalesce(s.qty, 0),
    round(coalesce(s.qty, 0) / p_days, 2),
    case when coalesce(s.qty, 0) > 0 then round(greatest(p.stock_quantity, 0) / (s.qty / p_days), 1) end,
    p.low_stock_threshold
  from public.products p
  left join sold s on s.pid = p.id
  where p.business_id = p_business_id and p.archived_at is null and p.track_stock
    and (coalesce(s.qty, 0) > 0 or p.stock_quantity <= coalesce(p.low_stock_threshold, 0))
  order by
    case when coalesce(s.qty, 0) > 0 then greatest(p.stock_quantity, 0) / (s.qty / p_days) end nulls last,
    p.stock_quantity,
    p.name
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
end $$;

create or replace function public.expenses_by_category(p_business_id uuid, p_from timestamptz, p_to timestamptz)
returns table (category text, label text, total_minor bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_permission(p_business_id, 'expenses.view');
  perform private.require_plus(p_business_id);
  if p_from is null or p_to is null or p_from >= p_to then
    perform private.invalid('period is not valid');
  end if;
  return query
  select e.expense_category, c.label, sum(e.amount_minor)::bigint
  from public.entries e
  join public.expense_categories c on c.key = e.expense_category
  where e.business_id = p_business_id and e.kind = 'expense'
    and e.occurred_at >= p_from and e.occurred_at < p_to
  group by e.expense_category, c.label, c.sort_order
  having sum(e.amount_minor) <> 0
  order by sum(e.amount_minor) desc, c.sort_order;
end $$;

create or replace function public.ai_find_product(p_business_id uuid, p_name text, p_limit int default 3)
returns table (
  product_name text,
  selling_price_minor bigint,
  stock_quantity numeric,
  track_stock boolean,
  low_stock_threshold numeric,
  unit_cost_minor bigint
)
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform private.require_plus(p_business_id);
  return query
    select p.name, p.selling_price_minor, p.stock_quantity, p.track_stock, p.low_stock_threshold, c.unit_cost_minor
    from public.products p
    left join public.product_costs c on c.product_id = p.id
    where p.business_id = p_business_id
      and p.archived_at is null
      and length(trim(coalesce(p_name, ''))) > 0
      and p.name ilike '%' || replace(replace(replace(trim(p_name), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    order by length(p.name), p.name
    limit least(greatest(coalesce(p_limit, 3), 1), 10);
end $$;

create or replace function public.ai_debts(p_business_id uuid, p_which text, p_today date)
returns table (debtor_name text, balance_minor bigint, due_on date, reason text)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_which not in ('open', 'overdue', 'due_soon') or p_today is null then
    raise exception 'invalid_input: which must be open, overdue or due_soon, with a day'
      using errcode = '22023';
  end if;
  perform private.require_plus(p_business_id);
  return query
    select d.debtor_name, d.balance_minor::bigint, d.due_on, d.reason
    from public.debt_balances d
    where d.business_id = p_business_id
      and d.status = 'open'
      and (p_which = 'open'
        or (p_which = 'overdue' and d.due_on < p_today)
        or (p_which = 'due_soon' and d.due_on between p_today and p_today + 3))
    order by d.due_on nulls last, d.debtor_name;
end $$;
