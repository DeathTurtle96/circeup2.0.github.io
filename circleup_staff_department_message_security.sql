-- Applied to the live CircleUp project on 2026-12-15.
-- Staff identity is derived from auth.uid() and trusted database records.
create or replace function public.circleup_staff_send_department_message(
  p_department text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sender uuid := auth.uid();
  v_assignment public.circleup_staff_assignments%rowtype;
  v_sender_name text;
  v_job text;
  v_message_id uuid;
  v_is_owner boolean;
begin
  if v_sender is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  if p_department not in ('moderation','account_enforcement','member_support','community_development','content_events') then
    raise exception 'Choose a valid staff department';
  end if;
  if p_body is null or char_length(trim(p_body)) < 1 or char_length(p_body) > 4000 then
    raise exception 'Messages must be 1–4,000 characters';
  end if;
  if not circleup_private.staff_can_access_department(p_department) then
    raise exception 'You do not have access to this department' using errcode = '42501';
  end if;
  v_is_owner := circleup_private.is_staff_owner();
  select coalesce(nullif(p.display_name,''), p.username, 'Staff member')
    into v_sender_name from public.profiles p where p.id = v_sender;
  if v_is_owner then
    v_job := 'Owner';
  else
    select a.* into v_assignment from public.circleup_staff_assignments a
      where a.user_id = v_sender and a.active order by a.appointed_at desc limit 1;
    if not found then raise exception 'Active staff access required' using errcode = '42501'; end if;
    v_job := case
      when v_assignment.position = 'director' then
        case when v_assignment.department = 'operations' then 'Director of Operations' else 'Director of Community' end
      when v_assignment.position = 'department_leader' then
        case v_assignment.department
          when 'moderation' then 'Moderation Department Leader'
          when 'account_enforcement' then 'Account Enforcement Department Leader'
          when 'member_support' then 'Member Support Department Leader'
          when 'community_development' then 'Community Development Department Leader'
          when 'content_events' then 'Content & Events Department Leader'
          else 'Department Leader' end
      else
        case v_assignment.department
          when 'moderation' then 'Moderation Team Member'
          when 'account_enforcement' then 'Account Enforcement Team Member'
          when 'member_support' then 'Member Support Team Member'
          when 'community_development' then 'Community Development Team Member'
          when 'content_events' then 'Content & Events Team Member'
          else 'Team Member' end
    end;
  end if;
  insert into public.circleup_staff_department_messages
    (department, sender_id, sender_name, sender_job, body)
  values (p_department, v_sender, coalesce(v_sender_name, 'CircleUp Owner'), v_job, trim(p_body))
  returning id into v_message_id;
  return jsonb_build_object('success', true, 'message_id', v_message_id);
end;
$function$;
revoke all on function public.circleup_staff_send_department_message(text, text) from public, anon, service_role;
grant execute on function public.circleup_staff_send_department_message(text, text) to authenticated;
drop policy if exists staff_department_messages_send on public.circleup_staff_department_messages;
