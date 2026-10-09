-- Evaluate auth.uid() once per query instead of once per row (Supabase
-- performance advisor: auth_rls_initplan).

alter policy "see own profile and co-members" on public.profiles
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.business_members me
      join public.business_members them on them.business_id = me.business_id
      where me.user_id = (select auth.uid()) and me.status = 'active'
        and them.user_id = profiles.user_id
    )
  );

alter policy "edit own profile" on public.profiles
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
