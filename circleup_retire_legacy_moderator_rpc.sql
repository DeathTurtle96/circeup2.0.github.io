-- Applied to the live CircleUp project on 2026-12-15.
-- The current staff/department system replaces the separate Moderator role.
-- This legacy RPC is not referenced by the current app and is no longer callable.
revoke all on function public.circleup_admin_set_role_permission(uuid, text, boolean)
  from public, anon, authenticated;
