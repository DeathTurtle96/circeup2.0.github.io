-- Applied to the live CircleUp project on 2026-12-15.
-- Additive performance indexes only. Existing receiver index is retained;
-- a duplicate receiver index was intentionally not added.
create index if not exists idx_circleup_staff_assignments_active_department
  on public.circleup_staff_assignments (active, department, position);
create index if not exists idx_circleup_staff_messages_sender_created
  on public.circleup_staff_messages (sender_id, created_at desc);
create index if not exists idx_circleup_staff_department_messages_department_created
  on public.circleup_staff_department_messages (department, created_at desc);
create index if not exists idx_circleup_admin_activity_created
  on public.circleup_admin_activity (created_at desc);
create index if not exists idx_circleup_account_appeals_status_created
  on public.circleup_account_appeals (status, created_at desc);
create index if not exists idx_circleup_security_alerts_created
  on public.circleup_security_alerts (created_at desc);
create index if not exists idx_reports_status_created
  on public.reports (status, created_at desc);
