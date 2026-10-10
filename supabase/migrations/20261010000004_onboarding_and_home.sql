-- Stage 4: business onboarding and the Home summary.

-- -----------------------------------------------------------------------------
-- create_business becomes safe to retry: the app generates the business id, so
-- a request repeated after a dropped connection returns the same business
-- instead of creating a second one.
-- -----------------------------------------------------------------------------

drop function public.create_business(text, text, text, text, text);

create function public.create_business(
  p_business_id uuid,
  p_name text,
  p_business_type text,
  p_country_code text,
  p_currency_code text,
  p_timezone text default 'UTC'
) returns uuid
language plpgsql security definer set search_path = '' as $$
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

  insert into public.businesses (id, name, business_type, country_code, currency_code, timezone, created_by)
  values (p_business_id, btrim(p_name), p_business_type, upper(p_country_code), upper(p_currency_code), p_timezone, auth.uid());

  insert into public.business_members (business_id, user_id, role)
  values (p_business_id, auth.uid(), 'owner');

  return p_business_id;
end $$;

revoke all on function public.create_business(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.create_business(uuid, text, text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- home_summary: figures for today / this week / this month in the business's
-- own time zone, compared with the same stretch of the previous period
-- (e.g. today until 10:00 vs yesterday until 10:00), so a morning never looks
-- like a bad day just because it isn't over yet. Weeks start on Monday.
-- Permission rules are those of period_summary, which it calls.
-- -----------------------------------------------------------------------------

create function public.home_summary(p_business_id uuid, p_period text, p_now timestamptz default now())
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text;
  v_local timestamp;
  v_start timestamp;
  v_step interval;
  v_from timestamptz;
  v_prev_from timestamptz;
  v_prev_to timestamptz;
begin
  perform private.require_permission(p_business_id, 'business.view');
  if p_period not in ('today', 'week', 'month') then
    perform private.invalid('period must be today, week or month');
  end if;

  select timezone into v_tz from public.businesses where id = p_business_id;
  v_local := p_now at time zone v_tz;
  v_start := date_trunc(case p_period when 'today' then 'day' when 'week' then 'week' else 'month' end, v_local);
  v_step := case p_period when 'today' then interval '1 day' when 'week' then interval '7 days' else interval '1 month' end;

  v_from := v_start at time zone v_tz;
  v_prev_from := (v_start - v_step) at time zone v_tz;
  v_prev_to := (v_local - v_step) at time zone v_tz;

  return jsonb_build_object(
    'period', p_period,
    'from', v_from,
    'to', p_now,
    'current', public.period_summary(p_business_id, v_from, p_now + interval '1 microsecond'),
    'previous', public.period_summary(p_business_id, v_prev_from, greatest(v_prev_to, v_prev_from + interval '1 microsecond'))
  );
end $$;

revoke all on function public.home_summary(uuid, text, timestamptz) from public, anon;
grant execute on function public.home_summary(uuid, text, timestamptz) to authenticated;
