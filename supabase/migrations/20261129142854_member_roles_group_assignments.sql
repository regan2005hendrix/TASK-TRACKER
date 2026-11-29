-- Add group-specific identity and capability data without treating a typed title as authority.
alter table public.group_members
  add column flat_label text not null default '' check (length(flat_label) <= 24),
  add column role_label text not null default '' check (length(role_label) <= 60),
  add column can_manage_tasks boolean not null default false;

update public.group_members m set can_manage_tasks = true
from public.groups g where g.id = m.group_id and g.owner_id = m.user_id;

alter table public.group_invitations
  add column flat_label text not null default '' check (length(flat_label) <= 24),
  add column role_label text not null default '' check (length(role_label) <= 60),
  add column can_manage_tasks boolean not null default false;

create function private.can_manage_group(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.groups g
    where g.id = p_group_id and g.owner_id = (select auth.uid()))
    or exists(select 1 from public.group_members m
      where m.group_id = p_group_id and m.user_id = (select auth.uid())
        and m.can_manage_tasks);
$$;
revoke all on function private.can_manage_group(uuid) from public;
grant execute on function private.can_manage_group(uuid) to authenticated;

create function private.apply_member_invitation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare invite public.group_invitations%rowtype;
begin
  if new.user_id is distinct from (select auth.uid()) then
    raise exception 'Members may only join as themselves';
  end if;
  if exists(select 1 from public.groups g where g.id = new.group_id and g.owner_id = new.user_id) then
    new.can_manage_tasks := true;
    new.flat_label := '';
    new.role_label := '';
  else
    select i.* into invite from public.group_invitations i
      where i.group_id = new.group_id and i.email = lower((select auth.jwt()->>'email'));
    if not found then raise exception 'A group invitation is required'; end if;
    new.can_manage_tasks := invite.can_manage_tasks;
    new.flat_label := invite.flat_label;
    new.role_label := invite.role_label;
  end if;
  return new;
end;
$$;
revoke all on function private.apply_member_invitation() from public;
create trigger members_apply_invitation before insert on public.group_members
for each row execute function private.apply_member_invitation();

create function private.guard_member_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare is_owner boolean;
begin
  if new.group_id is distinct from old.group_id or new.user_id is distinct from old.user_id
     or new.joined_at is distinct from old.joined_at then
    raise exception 'Membership identity cannot be changed';
  end if;
  select exists(select 1 from public.groups g where g.id = old.group_id
    and g.owner_id = (select auth.uid())) into is_owner;
  if new.can_manage_tasks is distinct from old.can_manage_tasks and not is_owner then
    raise exception 'Only the group owner may change task-management access';
  end if;
  if not is_owner and not private.can_manage_group(old.group_id) then
    raise exception 'Only group managers may edit member labels';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_member_edit() from public;
create trigger members_guard_edit before update on public.group_members
for each row execute function private.guard_member_edit();
grant update(flat_label, role_label, can_manage_tasks) on public.group_members to authenticated;
create policy members_update on public.group_members for update to authenticated
  using (private.can_manage_group(group_id))
  with check (private.can_manage_group(group_id));

-- Contact details are not available through the group-wide profiles SELECT policy.
create table public.member_contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null,
  phone text not null default '' check (length(phone) <= 32),
  created_at timestamptz not null default now()
);
insert into public.member_contacts(user_id,email)
  select id,email from public.profiles;
alter table public.member_contacts enable row level security;
revoke all on public.member_contacts from anon, authenticated;
grant select, insert, update(phone) on public.member_contacts to authenticated;

create function private.can_view_contact(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user_id = (select auth.uid()) or exists (
    select 1 from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    join public.groups g on g.id = mine.group_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
      and (g.owner_id = mine.user_id or mine.can_manage_tasks)
  );
$$;
revoke all on function private.can_view_contact(uuid) from public;
grant execute on function private.can_view_contact(uuid) to authenticated;
create policy contacts_read on public.member_contacts for select to authenticated
  using (private.can_view_contact(user_id));
create policy contacts_insert on public.member_contacts for insert to authenticated
  with check (user_id = (select auth.uid()) and email = lower((select auth.jwt()->>'email')));
create policy contacts_update on public.member_contacts for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and email = lower((select auth.jwt()->>'email')));

alter table public.profiles add column avatar_path text;
revoke select on public.profiles from authenticated;
grant select(id,display_name,avatar_path) on public.profiles to authenticated;
grant update(avatar_path) on public.profiles to authenticated;
create function private.guard_avatar_path() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.avatar_path is not null and split_part(new.avatar_path,'/',1) <> new.id::text then
    raise exception 'Profile photo must be stored under the account ID';
  end if;
  return new;
end;
$$;
create trigger profiles_guard_avatar before insert or update on public.profiles
for each row execute function private.guard_avatar_path();

-- The old task assignee/status columns stay for migration compatibility; new writes use assignments.
alter table public.tasks alter column assignee_id drop not null;
alter table public.tasks add constraint tasks_id_group_unique unique(id,group_id);

create table public.task_assignments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  group_id uuid not null,
  assignee_id uuid not null,
  status text not null default 'Open' check (status in ('Open','In progress','Blocked','Done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(task_id,assignee_id),
  foreign key(task_id,group_id) references public.tasks(id,group_id) on delete cascade,
  foreign key(group_id,assignee_id) references public.group_members(group_id,user_id)
);
insert into public.task_assignments(task_id,group_id,assignee_id,status,created_at,updated_at)
  select id,group_id,assignee_id,status,created_at,updated_at from public.tasks
  where assignee_id is not null;

alter table public.task_events add column assignment_id uuid references public.task_assignments(id) on delete cascade;
update public.task_events e set assignment_id = a.id
  from public.task_assignments a where a.task_id = e.task_id;
alter table public.task_events alter column assignment_id set not null;

drop trigger tasks_status_before_update on public.tasks;
revoke update(status) on public.tasks from authenticated;
drop policy tasks_update on public.tasks;
drop policy tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert to authenticated
  with check (creator_id = (select auth.uid()) and private.can_manage_group(group_id));

create function private.record_assignment_change() returns trigger
language plpgsql security definer set search_path = '' as $$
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
    if not private.can_manage_group(old.group_id) then
      raise exception 'Only a task manager can reassign work';
    end if;
    new.status := 'Open';
    insert into public.task_events(task_id,assignment_id,actor_id,status,note)
      values(new.task_id,new.id,(select auth.uid()),new.status,
        'Reassigned from ' || old.assignee_id::text || ' to ' || new.assignee_id::text || '.');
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
create trigger assignments_record_insert after insert on public.task_assignments
for each row execute function private.record_assignment_change();
create trigger assignments_record_update before update on public.task_assignments
for each row execute function private.record_assignment_change();

alter table public.task_assignments enable row level security;
revoke all on public.task_assignments from anon, authenticated;
grant select, insert, update(status,assignee_id) on public.task_assignments to authenticated;
create policy assignments_read on public.task_assignments for select to authenticated
  using (private.is_group_member(group_id));
create policy assignments_insert on public.task_assignments for insert to authenticated
  with check (private.can_manage_group(group_id));
create policy assignments_update on public.task_assignments for update to authenticated
  using (private.is_group_member(group_id)
    and (assignee_id = (select auth.uid()) or private.can_manage_group(group_id)))
  with check (private.is_group_member(group_id)
    and (assignee_id = (select auth.uid()) or private.can_manage_group(group_id)));

drop policy events_insert on public.task_events;
create policy events_insert on public.task_events for insert to authenticated
  with check (actor_id = (select auth.uid()) and exists (
    select 1 from public.task_assignments a
    where a.id = task_events.assignment_id and a.task_id = task_events.task_id
      and a.status = task_events.status
      and a.assignee_id = (select auth.uid())));
create index task_assignments_group_task on public.task_assignments(group_id,task_id);
create index task_assignments_assignee on public.task_assignments(assignee_id);
create index task_events_assignment on public.task_events(assignment_id,created_at desc);

-- An invoker RPC gives bulk creation a single transaction while retaining RLS checks.
create function public.create_group_task(
  p_group_id uuid, p_title text, p_details text, p_kind text,
  p_deadline date, p_assignees uuid[]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare task_id uuid;
begin
  if p_assignees is null or cardinality(p_assignees) < 1 or cardinality(p_assignees) > 500
     or exists(select 1 from unnest(p_assignees) x where x is null) then
    raise exception 'Select between 1 and 500 members';
  end if;
  insert into public.tasks(group_id,title,details,kind,creator_id,deadline)
    values(p_group_id,btrim(p_title),coalesce(btrim(p_details),''),p_kind,(select auth.uid()),p_deadline)
    returning id into task_id;
  insert into public.task_assignments(task_id,group_id,assignee_id)
    select task_id,p_group_id,x from (select distinct unnest(p_assignees) x) people;
  return task_id;
end;
$$;
revoke all on function public.create_group_task(uuid,text,text,text,date,uuid[]) from public;
grant execute on function public.create_group_task(uuid,text,text,text,date,uuid[]) to authenticated;

alter publication supabase_realtime add table public.task_assignments;
alter publication supabase_realtime add table public.group_members;
