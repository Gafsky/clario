-- Lookups for Clario's AI assistant that the app calls as the signed-in person.
-- Both are SECURITY INVOKER: row-level security applies exactly as it does to
-- the app's own screens (a staff member never sees buying costs, and nobody
-- sees another business).

-- Products whose name contains the text, shortest name first.
create function public.ai_find_product(p_business_id uuid, p_name text, p_limit int default 3)
returns table (
  product_name text,
  selling_price_minor bigint,
  stock_quantity numeric,
  track_stock boolean,
  low_stock_threshold numeric,
  unit_cost_minor bigint
)
language sql stable security invoker set search_path = '' as $$
  select p.name, p.selling_price_minor, p.stock_quantity, p.track_stock, p.low_stock_threshold, c.unit_cost_minor
  from public.products p
  left join public.product_costs c on c.product_id = p.id
  where p.business_id = p_business_id
    and p.archived_at is null
    and length(trim(coalesce(p_name, ''))) > 0
    and p.name ilike '%' || replace(replace(replace(trim(p_name), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by length(p.name), p.name
  limit least(greatest(coalesce(p_limit, 3), 1), 10)
$$;

-- Open debts: all, overdue (due before p_today) or due within 3 days of p_today.
-- p_today is the person's own calendar day (their phone's time zone).
create function public.ai_debts(p_business_id uuid, p_which text, p_today date)
returns table (debtor_name text, balance_minor bigint, due_on date, reason text)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_which not in ('open', 'overdue', 'due_soon') or p_today is null then
    raise exception 'invalid_input: which must be open, overdue or due_soon, with a day'
      using errcode = '22023';
  end if;
  return query
    select d.debtor_name, d.balance_minor::bigint, d.due_on, d.reason
    from public.debt_balances d
    where d.business_id = p_business_id
      and d.status = 'open'
      and (p_which = 'open'
        or (p_which = 'overdue' and d.due_on < p_today)
        or (p_which = 'due_soon' and d.due_on between p_today and p_today + 3))
    order by d.due_on nulls last, d.debtor_name;
end;
$$;

revoke execute on function public.ai_find_product(uuid, text, int) from public, anon;
revoke execute on function public.ai_debts(uuid, text, date) from public, anon;
grant execute on function public.ai_find_product(uuid, text, int) to authenticated;
grant execute on function public.ai_debts(uuid, text, date) to authenticated;
