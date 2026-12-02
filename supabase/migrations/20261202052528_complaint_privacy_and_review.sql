-- A group member can see only their assigned work and complaints they filed.
-- The owner and members granted task-management access can see all group work.
create function private.can_view_task(p_task_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks t
    join public.group_members m on m.group_id = t.group_id
      and m.user_id = (select auth.uid())
    where t.id = p_task_id
      and (
        private.can_manage_group(t.group_id)
        or (t.kind = 'Complaint' and t.creator_id = (select auth.uid()))
        or exists (
          select 1 from public.task_assignments a
          where a.task_id = t.id and a.assignee_id = (select auth.uid())
        )
      )
  );
$$;
revoke all on function private.can_view_task(uuid) from public;
grant execute on function private.can_view_task(uuid) to authenticated;

drop policy tasks_read on public.tasks;
create policy tasks_read on public.tasks for select to authenticated
  using (private.can_view_task(id));
drop policy assignments_read on public.task_assignments;
create policy assignments_read on public.task_assignments for select to authenticated
  using (private.can_view_task(task_id));
drop policy events_read on public.task_events;
create policy events_read on public.task_events for select to authenticated
  using (private.can_view_task(task_id));
drop policy evidence_read on public.task_evidence;
create policy evidence_read on public.task_evidence for select to authenticated
  using (private.can_view_task(task_id));
drop policy task_evidence_read on storage.objects;
create policy task_evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'task-evidence' and exists (
    select 1 from public.task_evidence e
    where e.storage_path = name and private.can_view_task(e.task_id)
  ));

-- Notes are allowed only on work the author may see.
drop policy events_insert on public.task_events;
create policy events_insert on public.task_events for insert to authenticated
  with check (
    actor_id = (select auth.uid()) and event_type = 'note'
    and length(btrim(note)) > 0 and private.can_view_task(task_id)
    and exists (
      select 1 from public.task_assignments a
      where a.id = task_events.assignment_id
        and a.task_id = task_events.task_id
        and a.status = task_events.status
    )
  );

-- Existing completed complaints stay in history after this migration.
alter table public.tasks add column complaint_confirmed_at timestamptz;
update public.tasks t set complaint_confirmed_at = now()
where t.kind = 'Complaint'
  and exists (select 1 from public.task_assignments a where a.task_id = t.id)
  and not exists (select 1 from public.task_assignments a
    where a.task_id = t.id and a.status <> 'Done');

alter table public.task_events drop constraint task_events_event_type_check;
alter table public.task_events add constraint task_events_event_type_check
  check (event_type in ('status', 'note', 'review'));

-- A later status change or reassignment invalidates a prior confirmation.
create function private.clear_complaint_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status
     or new.assignee_id is distinct from old.assignee_id then
    update public.tasks t set complaint_confirmed_at = null
      where t.id = new.task_id and t.kind = 'Complaint'
        and t.complaint_confirmed_at is not null;
  end if;
  return new;
end;
$$;
revoke all on function private.clear_complaint_confirmation() from public;
create trigger assignments_clear_complaint_confirmation
after update of status, assignee_id on public.task_assignments
for each row execute function private.clear_complaint_confirmation();

-- A reporter can reopen Done work through review_complaint. The browser's
-- ordinary assignment UPDATE policy does not permit a non-assignee to do so.
create or replace function private.record_assignment_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_name text;
  new_name text;
  import_actor uuid;
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is null then
      if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
        raise exception 'A signed-in actor is required';
      end if;
      select t.creator_id into import_actor from public.tasks t where t.id = new.task_id;
    else
      import_actor := (select auth.uid());
    end if;
    insert into public.task_events(task_id,assignment_id,actor_id,status,note)
      values(new.task_id,new.id,import_actor,new.status,'Assigned this task.');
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
    if old.assignee_id is distinct from (select auth.uid())
      and not (old.status = 'Done' and new.status = 'Open' and exists (
        select 1 from public.tasks t where t.id = old.task_id
          and t.kind = 'Complaint' and t.creator_id = (select auth.uid())
      )) then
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

-- Reopening begins a new reminder cycle and queues an assignment email.
create or replace function private.track_reminder_response() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee_id is distinct from old.assignee_id
     or (old.status = 'Done' and new.status = 'Open') then
    new.reminder_reset_at := now();
    new.responded_at := null;
  elsif new.status is distinct from old.status then
    new.responded_at := now();
  end if;
  return new;
end;
$$;

create or replace function private.queue_assignment_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id
     or (old.status = 'Done' and new.status = 'Open') then
    if exists (select 1 from public.group_email_settings s
      where s.group_id = new.group_id and s.enabled) then
      insert into private.mail_pilot_jobs(event_key, group_id, assignment_id, assignee_id, kind)
      values ('assigned:' || new.id::text || ':' || new.assignee_id::text || ':' ||
        new.reminder_reset_at::text, new.group_id, new.id, new.assignee_id, 'assigned')
      on conflict (event_key) do nothing;
    end if;
  end if;
  return new;
end;
$$;
drop trigger assignments_queue_email on public.task_assignments;
create trigger assignments_queue_email after insert or update of assignee_id, status
on public.task_assignments for each row execute function private.queue_assignment_email();

-- Only the person who filed a completed complaint may confirm or reopen it.
create function public.review_complaint(p_task_id uuid, p_confirm boolean, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  complaint public.tasks%rowtype;
  event_assignment uuid;
  clean_note text := btrim(coalesce(p_note, ''));
begin
  select * into complaint from public.tasks where id = p_task_id for update;
  if actor is null or not found or complaint.kind <> 'Complaint'
     or complaint.creator_id <> actor or not private.is_group_member(complaint.group_id) then
    raise exception 'Only the complaint reporter may review this complaint';
  end if;
  if p_confirm and complaint.complaint_confirmed_at is not null then
    raise exception 'This complaint was already confirmed';
  end if;
  if p_confirm is null or length(clean_note) > 2000
     or (not p_confirm and length(clean_note) = 0) then
    raise exception 'A reason is required when reopening, up to 2000 characters';
  end if;
  perform 1 from public.task_assignments a where a.task_id = p_task_id for update;
  if not found or exists (select 1 from public.task_assignments a
      where a.task_id = p_task_id and a.status <> 'Done') then
    raise exception 'All assigned work must be Done before review';
  end if;
  select id into event_assignment from public.task_assignments
    where task_id = p_task_id order by id limit 1;

  if p_confirm then
    update public.tasks set complaint_confirmed_at = now() where id = p_task_id;
    insert into public.task_events(task_id,assignment_id,actor_id,status,note,event_type)
      values (p_task_id,event_assignment,actor,'Done','Reporter confirmed this complaint was fixed.','review');
  else
    update public.tasks set complaint_confirmed_at = null where id = p_task_id;
    update public.task_assignments set status = 'Open'
      where task_id = p_task_id and status = 'Done';
    insert into public.task_events(task_id,assignment_id,actor_id,status,note,event_type)
      values (p_task_id,event_assignment,actor,'Open','Reporter says it is not fixed: ' || clean_note,'review');
  end if;
end;
$$;
revoke all on function public.review_complaint(uuid,boolean,text) from public, anon;
grant execute on function public.review_complaint(uuid,boolean,text) to authenticated;
