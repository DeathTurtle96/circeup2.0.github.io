-- Applied to the live CircleUp project on 2026-12-15.
-- Enables Postgres Changes notifications for staff-to-staff messages.
-- The table's SELECT RLS policy continues to restrict each staff member
-- to messages where they are sender or receiver and have active staff access.
alter publication supabase_realtime add table public.circleup_staff_messages;
