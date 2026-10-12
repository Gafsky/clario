-- Clario engine: insight functions used by the dashboard and by Clario's own
-- AI model as its tools. The model never calculates figures itself; it asks
-- these functions, which apply the same permission rules as everything else.

-- Best-selling products in a period, by money in, profit or quantity.
-- Profit is null for people who may not see it, and ranking by profit
-- requires that permission.
create function public.top_products(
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

-- Figures for each of the last p_days days, in the phone's (or business's)
-- time zone, using period_summary so the same permission masking applies.
create function public.daily_series(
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

-- What to restock: how fast each counted product sold over the last p_days
-- days and roughly how many days of stock are left at that pace.
create function public.restock_suggestions(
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

-- Spending by category in a period (corrections cancel out).
create function public.expenses_by_category(p_business_id uuid, p_from timestamptz, p_to timestamptz)
returns table (category text, label text, total_minor bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform private.require_permission(p_business_id, 'expenses.view');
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

revoke all on function public.top_products(uuid, timestamptz, timestamptz, text, int) from public, anon;
revoke all on function public.daily_series(uuid, int, text, timestamptz) from public, anon;
revoke all on function public.restock_suggestions(uuid, int, int, timestamptz) from public, anon;
revoke all on function public.expenses_by_category(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.top_products(uuid, timestamptz, timestamptz, text, int) to authenticated;
grant execute on function public.daily_series(uuid, int, text, timestamptz) to authenticated;
grant execute on function public.restock_suggestions(uuid, int, int, timestamptz) to authenticated;
grant execute on function public.expenses_by_category(uuid, timestamptz, timestamptz) to authenticated;
