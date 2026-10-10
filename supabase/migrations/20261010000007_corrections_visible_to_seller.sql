-- Staff see only their own sales. When someone else (e.g. the owner) corrects
-- one of those sales, the staff member must be able to see that correction,
-- or their sale would look uncorrected to them.

create function private.reverses_own_sale(p_original_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.entries o
    where o.id = p_original_id and o.kind = 'sale' and o.recorded_by = auth.uid()
  );
$$;

revoke all on function private.reverses_own_sale(uuid) from public, anon;
grant execute on function private.reverses_own_sale(uuid) to authenticated;

drop policy "entries by kind" on public.entries;
create policy "entries by kind" on public.entries
  for select to authenticated using (
    private.can_view_entry(business_id, kind, recorded_by)
    or (reverses_entry_id is not null and private.is_member(business_id) and private.reverses_own_sale(reverses_entry_id))
  );
