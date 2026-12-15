-- Applied to the live CircleUp project on 2026-12-15.
-- Preserve Owner/admin permission while allowing active Moderation staff and
-- Operations Directors (through staff_can_access_department) to read and add
-- private moderation case notes. INSERTs remain restricted to the signed-in
-- author. No other departments receive access.

drop policy if exists "Staff with moderation permissions add notes"
  on public.circleup_moderation_notes;
create policy "Staff with moderation permissions add notes"
on public.circleup_moderation_notes
for insert
to authenticated
with check (
  author_id = (select auth.uid())
  and (
    circleup_private.has_admin_permission('manage_reports')
    or circleup_private.staff_can_access_department('moderation')
  )
);

drop policy if exists "Staff with moderation permissions read notes"
  on public.circleup_moderation_notes;
create policy "Staff with moderation permissions read notes"
on public.circleup_moderation_notes
for select
to authenticated
using (
  circleup_private.has_admin_permission('manage_reports')
  or circleup_private.staff_can_access_department('moderation')
);
