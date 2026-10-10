-- Founder decision (2026-10-10): "today", "this week" and "this month" follow
-- the time zone of the phone being used. The app sends it; the business's
-- saved time zone is the fallback when none (or an unknown one) is sent.

drop function public.home_summary(uuid, text, timestamptz);

create function public.home_summary(
  p_business_id uuid,
  p_period text,
  p_now timestamptz default now(),
  p_timezone text default null
)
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

  if p_timezone is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    v_tz := p_timezone;
  else
    select timezone into v_tz from public.businesses where id = p_business_id;
  end if;

  v_local := p_now at time zone v_tz;
  v_start := date_trunc(case p_period when 'today' then 'day' when 'week' then 'week' else 'month' end, v_local);
  v_step := case p_period when 'today' then interval '1 day' when 'week' then interval '7 days' else interval '1 month' end;

  v_from := v_start at time zone v_tz;
  v_prev_from := (v_start - v_step) at time zone v_tz;
  v_prev_to := (v_local - v_step) at time zone v_tz;

  return jsonb_build_object(
    'period', p_period,
    'timezone', v_tz,
    'from', v_from,
    'to', p_now,
    'current', public.period_summary(p_business_id, v_from, p_now + interval '1 microsecond'),
    'previous', public.period_summary(p_business_id, v_prev_from, greatest(v_prev_to, v_prev_from + interval '1 microsecond'))
  );
end $$;

revoke all on function public.home_summary(uuid, text, timestamptz, text) from public, anon;
grant execute on function public.home_summary(uuid, text, timestamptz, text) to authenticated;
