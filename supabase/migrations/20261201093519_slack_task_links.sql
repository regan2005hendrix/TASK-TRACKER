-- The Slack pilot is server-only. Browser users never read or write these rows.
create table public.slack_task_links (
  task_id uuid primary key references public.tasks(id) on delete cascade,
  slack_team_id text not null,
  slack_channel_id text not null,
  slack_thread_ts text not null,
  slack_source_ts text not null,
  slack_source_user_id text not null,
  slack_target_user_id text not null,
  last_source_ts text not null,
  completion_claimed_at timestamptz,
  completion_message_ts text,
  created_at timestamptz not null default now(),
  unique (slack_team_id, slack_channel_id, slack_thread_ts, slack_target_user_id)
);

create table public.slack_import_events (
  slack_event_id text primary key,
  task_id uuid references public.tasks(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.slack_task_links enable row level security;
alter table public.slack_import_events enable row level security;
revoke all on public.slack_task_links, public.slack_import_events from anon, authenticated;

-- A verified server import uses the group owner as the database actor. Normal
-- member updates retain the original auth.uid() checks in this trigger.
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
