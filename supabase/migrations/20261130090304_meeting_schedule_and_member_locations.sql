-- A meeting uses the existing task/assignment workflow, with a scheduled
-- interval stored as absolute times so members see it in their local zone.
alter table public.tasks drop constraint tasks_kind_check;
alter table public.tasks add constraint tasks_kind_check
  check (kind in ('Task', 'Complaint', 'Meeting'));
alter table public.tasks
  add column meeting_start_at timestamptz,
  add column meeting_end_at timestamptz;
alter table public.tasks add constraint meeting_schedule_valid check (
  (kind = 'Meeting' and deadline is not null
    and meeting_start_at is not null and meeting_end_at is not null
    and meeting_start_at < meeting_end_at)
  or (kind <> 'Meeting' and meeting_start_at is null and meeting_end_at is null)
);

-- Room/building descriptions need more space than a short flat number.
alter table public.group_members drop constraint group_members_flat_label_check;
alter table public.group_members add constraint group_members_flat_label_check
  check (length(flat_label) <= 80);
alter table public.group_invitations drop constraint group_invitations_flat_label_check;
alter table public.group_invitations add constraint group_invitations_flat_label_check
  check (length(flat_label) <= 80);

create function public.create_group_meeting(
  p_group_id uuid, p_title text, p_details text, p_meeting_date date,
  p_start_at timestamptz, p_end_at timestamptz, p_assignees uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare meeting_id uuid;
begin
  if p_assignees is null or cardinality(p_assignees) < 1 or cardinality(p_assignees) > 500
     or exists(select 1 from unnest(p_assignees) x where x is null) then
    raise exception 'Select between 1 and 500 members';
  end if;
  if p_meeting_date is null or p_start_at is null or p_end_at is null
     or p_start_at >= p_end_at then
    raise exception 'Choose a meeting date and an end time after the start time';
  end if;
  insert into public.tasks(group_id, title, details, kind, creator_id, deadline,
                           meeting_start_at, meeting_end_at)
    values(p_group_id, btrim(p_title), coalesce(btrim(p_details), ''), 'Meeting',
           (select auth.uid()), p_meeting_date, p_start_at, p_end_at)
    returning id into meeting_id;
  insert into public.task_assignments(task_id, group_id, assignee_id)
    select meeting_id, p_group_id, x from (select distinct unnest(p_assignees) x) people;
  return meeting_id;
end;
$$;
revoke all on function public.create_group_meeting(uuid,text,text,date,timestamptz,timestamptz,uuid[]) from public, anon;
grant execute on function public.create_group_meeting(uuid,text,text,date,timestamptz,timestamptz,uuid[]) to authenticated;
