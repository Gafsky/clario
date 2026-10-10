-- Stage 5: products and stock — editing, cost corrections, archiving and the
-- low-stock list. Stock levels are still only ever changed by ledger entries
-- (sales, stock purchases, adjustments), never edited directly.

-- Edits everything about a product except its stock level and buying cost.
-- The app sends every field; null clears an optional one.
create function public.update_product(
  p_product_id uuid,
  p_name text,
  p_selling_price_minor bigint,
  p_category text default null,
  p_sku text default null,
  p_target_price_minor bigint default null,
  p_track_stock boolean default true,
  p_low_stock_threshold numeric default null,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.products where id = p_product_id;
  perform private.require_permission(v_business, 'products.manage');
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    perform private.invalid('product name must be 1 to 120 characters');
  end if;
  if p_selling_price_minor is null or p_selling_price_minor < 0 then
    perform private.invalid('selling price is required');
  end if;
  if p_low_stock_threshold is not null and p_low_stock_threshold < 0 then
    perform private.invalid('low-stock alert cannot be negative');
  end if;

  update public.products set
    name = btrim(p_name),
    category = nullif(btrim(p_category), ''),
    sku = nullif(btrim(p_sku), ''),
    selling_price_minor = p_selling_price_minor,
    target_price_minor = p_target_price_minor,
    track_stock = coalesce(p_track_stock, true),
    low_stock_threshold = p_low_stock_threshold,
    notes = nullif(btrim(p_notes), '')
  where id = p_product_id;

  return p_product_id;
end $$;

-- Corrects the buying cost per item (for example a typo when the product was
-- added). Past sales keep the cost they were recorded with. Audited.
create function public.set_product_cost(p_product_id uuid, p_unit_cost_minor bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.products where id = p_product_id;
  perform private.require_permission(v_business, 'products.manage');
  perform private.require_permission(v_business, 'products.view_cost');
  if p_unit_cost_minor is null or p_unit_cost_minor not between 0 and 1000000000000000 then
    perform private.invalid('buying cost is not valid');
  end if;

  insert into public.product_costs (product_id, business_id, unit_cost_minor)
  values (p_product_id, v_business, p_unit_cost_minor)
  on conflict (product_id) do update set unit_cost_minor = excluded.unit_cost_minor;

  return p_product_id;
end $$;

-- Archiving hides a product from lists and new sales; its history stays.
create function public.set_product_archived(p_product_id uuid, p_archived boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.products where id = p_product_id;
  perform private.require_permission(v_business, 'products.manage');
  update public.products
  set archived_at = case when p_archived then coalesce(archived_at, now()) end
  where id = p_product_id;
  return p_product_id;
end $$;

-- Products at or below their low-stock alert. security_invoker: the caller's
-- own row-level security applies, so it only ever shows their business.
create view public.low_stock_products with (security_invoker = true) as
select id, business_id, name, stock_quantity, low_stock_threshold
from public.products
where archived_at is null
  and track_stock
  and low_stock_threshold is not null
  and stock_quantity <= low_stock_threshold;

grant select on public.low_stock_products to authenticated;

revoke all on function public.update_product(uuid, text, bigint, text, text, bigint, boolean, numeric, text) from public, anon;
revoke all on function public.set_product_cost(uuid, bigint) from public, anon;
revoke all on function public.set_product_archived(uuid, boolean) from public, anon;
grant execute on function public.update_product(uuid, text, bigint, text, text, bigint, boolean, numeric, text) to authenticated;
grant execute on function public.set_product_cost(uuid, bigint) to authenticated;
grant execute on function public.set_product_archived(uuid, boolean) to authenticated;
