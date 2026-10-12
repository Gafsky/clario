-- Stage 8: debts — sales on credit, editing, write-offs, and a balance view the
-- app can use. Money owed TO the business.
--
-- Accounting rule: a sale on credit is revenue on the day of the sale. When the
-- customer pays later it is a debt payment (cash in), never a second sale.

alter table public.debts
  add column sale_entry_id uuid,
  add column write_off_reason text check (char_length(write_off_reason) <= 300),
  add foreign key (business_id, sale_entry_id) references public.entries (business_id, id);

create index debts_sale on public.debts (sale_entry_id) where sale_entry_id is not null;

-- Balance per debt. "Overdue" depends on the phone's date, so the app works it
-- out from due_on; this view only says open / settled / written off.
drop view public.debt_balances;
create view public.debt_balances with (security_invoker = true) as
select
  d.id as debt_id,
  d.business_id,
  d.debtor_name,
  d.reason,
  d.notes,
  d.amount_minor,
  coalesce(sum(e.amount_minor), 0)::bigint as paid_minor,
  (d.amount_minor - coalesce(sum(e.amount_minor), 0))::bigint as balance_minor,
  d.incurred_on,
  d.due_on,
  d.sale_entry_id,
  d.written_off_at,
  d.write_off_reason,
  d.created_at,
  d.created_by,
  case
    when d.written_off_at is not null then 'written_off'
    when d.amount_minor - coalesce(sum(e.amount_minor), 0) <= 0 then 'settled'
    else 'open'
  end as status
from public.debts d
left join public.entries e
  on e.debt_id = d.id and e.business_id = d.business_id and e.kind = 'debt_payment'
group by d.id;

grant select on public.debt_balances to authenticated;

-- A sale where the customer pays some or none now. Records the sale (full
-- amount, as revenue today) and a debt for the unpaid part, in one step, so
-- there's never a sale without its debt or the other way round.
create function public.record_credit_sale(
  p_entry_id uuid,
  p_debt_id uuid,
  p_business_id uuid,
  p_lines jsonb,
  p_paid_now_minor bigint,
  p_debtor_name text,
  p_due_on date default null,
  p_occurred_at timestamptz default now(),
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_total bigint;
  v_tz text;
begin
  perform private.require_permission(p_business_id, 'sales.record');
  perform private.require_permission(p_business_id, 'debts.record');
  -- Safe retry: the same request already went through.
  if exists (select 1 from public.debts where id = p_debt_id and business_id = p_business_id and sale_entry_id = p_entry_id) then
    return p_entry_id;
  end if;
  if p_debtor_name is null or char_length(btrim(p_debtor_name)) not between 1 and 120 then
    perform private.invalid('say who owes the money');
  end if;

  perform public.record_sale(p_entry_id, p_business_id, p_lines, p_occurred_at, p_debtor_name, p_note);
  select amount_minor into v_total from public.entries where id = p_entry_id;
  select timezone into v_tz from public.businesses where id = p_business_id;

  if p_paid_now_minor is null or p_paid_now_minor < 0 or p_paid_now_minor >= v_total then
    perform private.invalid('the amount paid now must be less than the sale total');
  end if;

  perform public.create_debt(
    p_debt_id, p_business_id, p_debtor_name, v_total - p_paid_now_minor,
    (p_occurred_at at time zone v_tz)::date, p_due_on, 'Sale on credit', null);
  update public.debts set sale_entry_id = p_entry_id where id = p_debt_id;

  return p_entry_id;
end $$;

-- Change who owes, why, when it's due, or notes. The amount can't change once
-- recorded: write it off and record a new one instead, so history stays honest.
create function public.update_debt(
  p_debt_id uuid,
  p_debtor_name text,
  p_due_on date,
  p_reason text,
  p_notes text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_debt record;
begin
  select business_id, incurred_on into v_debt from public.debts where id = p_debt_id;
  perform private.require_permission(v_debt.business_id, 'debts.record');
  if p_debtor_name is null or char_length(btrim(p_debtor_name)) not between 1 and 120 then
    perform private.invalid('say who owes the money');
  end if;
  if p_due_on is not null and p_due_on < v_debt.incurred_on then
    perform private.invalid('the due date can’t be before the debt started');
  end if;
  update public.debts
  set debtor_name = btrim(p_debtor_name), due_on = p_due_on,
      reason = nullif(btrim(p_reason), ''), notes = nullif(btrim(p_notes), '')
  where id = p_debt_id;
  return p_debt_id;
end $$;

-- Give up on what's left of a debt. Owner or manager only (the same people who
-- may correct entries). Payments already received stay counted.
create function public.write_off_debt(p_debt_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.debts where id = p_debt_id;
  perform private.require_permission(v_business, 'debts.record');
  perform private.require_permission(v_business, 'entries.reverse');
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 300 then
    perform private.invalid('a reason is required');
  end if;
  update public.debts
  set written_off_at = coalesce(written_off_at, now()), written_off_by = coalesce(written_off_by, auth.uid()),
      write_off_reason = coalesce(write_off_reason, btrim(p_reason))
  where id = p_debt_id;
  return p_debt_id;
end $$;

revoke all on function public.record_credit_sale(uuid, uuid, uuid, jsonb, bigint, text, date, timestamptz, text) from public, anon;
revoke all on function public.update_debt(uuid, text, date, text, text) from public, anon;
revoke all on function public.write_off_debt(uuid, text) from public, anon;
grant execute on function public.record_credit_sale(uuid, uuid, uuid, jsonb, bigint, text, date, timestamptz, text) to authenticated;
grant execute on function public.update_debt(uuid, text, date, text, text) to authenticated;
grant execute on function public.write_off_debt(uuid, text) to authenticated;
