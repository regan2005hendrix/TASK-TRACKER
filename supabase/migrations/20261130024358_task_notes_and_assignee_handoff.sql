-- Notes belong to a task's shared history. Reassignment is a handoff that
-- resets the current assignment to Open and keeps earlier events intact.
alter table public.task_events
  add column event_type text not null default 'status'
  check (event_type in ('status', 'note'));

drop policy events_insert on public.task_events;
create policy events_insert on public.task_events for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and event_type = 'note'
    and length(btrim(note)) > 0
    and exists (
      select 1 from public.task_assignments a
      where a.id = task_events.assignment_id
        and a.task_id = task_events.task_id
        and a.status = task_events.status
        and private.is_group_member(a.group_id)
    )
  );

drop policy assignments_update on public.task_assignments;
create policy assignments_update on public.task_assignments for update to authenticated
  using (private.is_group_member(group_id)
    and (assignee_id = (select auth.uid()) or private.can_manage_group(group_id)))
  with check (private.is_group_member(group_id));

create or replace function private.record_assignment_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_name text;
  new_name text;
begin
  if tg_op = 'INSERT' then
    insert into public.task_events(task_id,assignment_id,actor_id,status,note)
      values(new.task_id,new.id,(select auth.uid()),new.status,'Assigned this task.');
    return new;
  end if;
  if new.task_id is distinct from old.task_id or new.group_id is distinct from old.group_id
     or new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'Assignment identity cannot be changed';
  end if;
  if new.assignee_id is distinct from old.assignee_id then
    if not (private.can_manage_group(old.group_id) or old.assignee_id = (select auth.uid())) then
      raise exception 'Only the assignee or a task manager can reassign work';
    end if;
    select coalesce(p.display_name, 'Member') into old_name
      from public.profiles p where p.id = old.assignee_id;
    select coalesce(p.display_name, 'Member') into new_name
      from public.profiles p where p.id = new.assignee_id;
    new.status := 'Open';
    insert into public.task_events(task_id,assignment_id,actor_id,status,note)
      values(new.task_id,new.id,(select auth.uid()),new.status,
        'Reassigned from ' || coalesce(old_name, 'Member') || ' to ' || coalesce(new_name, 'Member') || '.');
  elsif new.status is distinct from old.status then
    if old.assignee_id is distinct from (select auth.uid()) then
      raise exception 'Only the assignee can change status';
    end if;
    insert into public.task_events(task_id,assignment_id,actor_id,status,note)
      values(new.task_id,new.id,(select auth.uid()),new.status,
        'Status changed from ' || old.status || ' to ' || new.status || '.');
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.record_assignment_change() from public;
