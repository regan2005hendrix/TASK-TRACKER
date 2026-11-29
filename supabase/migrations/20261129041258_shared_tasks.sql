create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 100),
  email text not null,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  kind text not null default 'Other' check (kind in ('Society','Small team','Club','Personal','Other')),
  owner_id uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.group_invitations (
  group_id uuid not null references public.groups(id) on delete cascade,
  email text not null,
  invited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (group_id, email),
  check (email = lower(email))
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- This non-exposed helper checks the actual database membership, never user metadata.
create function private.is_group_member(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = (select auth.uid()));
$$;
revoke all on function private.is_group_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_group_member(uuid) to authenticated;

create function private.shares_group(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user_id = (select auth.uid()) or exists (
    select 1 from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;
revoke all on function private.shares_group(uuid) from public;
grant execute on function private.shares_group(uuid) to authenticated;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  details text not null default '',
  kind text not null default 'Task' check (kind in ('Task','Complaint')),
  assignee_id uuid not null,
  creator_id uuid not null references auth.users(id),
  deadline date not null,
  status text not null default 'Open' check (status in ('Open','In progress','Blocked','Done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (group_id, assignee_id) references public.group_members(group_id,user_id)
);

create table public.task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  status text not null check (status in ('Open','In progress','Blocked','Done')),
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now()
);

create function private.record_status_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    insert into public.task_events(task_id,actor_id,status,note)
    values(new.id, (select auth.uid()), new.status,
      'Status changed from ' || old.status || ' to ' || new.status || '.');
  end if;
  return new;
end;
$$;
create trigger tasks_status_before_update before update on public.tasks
for each row execute function private.record_status_change();

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_invitations enable row level security;
alter table public.group_members enable row level security;
alter table public.tasks enable row level security;
alter table public.task_events enable row level security;

revoke all on public.profiles, public.groups, public.group_invitations,
  public.group_members, public.tasks, public.task_events from anon, authenticated;
grant select, insert, update(display_name,email) on public.profiles to authenticated;
grant select, insert, update(name,kind), delete on public.groups to authenticated;
grant select, insert, delete on public.group_invitations to authenticated;
grant select, insert, delete on public.group_members to authenticated;
grant select, insert, update(status), delete on public.tasks to authenticated;
grant select, insert on public.task_events to authenticated;

create policy profiles_read on public.profiles for select to authenticated
  using (private.shares_group(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and email = lower((select auth.jwt()->>'email')));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and email = lower((select auth.jwt()->>'email')));

create policy groups_read on public.groups for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_group_member(id));
create policy groups_insert on public.groups for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy groups_update on public.groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy groups_delete on public.groups for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy invitations_read on public.group_invitations for select to authenticated
  using (email = lower((select auth.jwt()->>'email')) or exists (
    select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));
create policy invitations_insert on public.group_invitations for insert to authenticated
  with check (invited_by = (select auth.uid()) and exists (
    select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));
create policy invitations_delete on public.group_invitations for delete to authenticated
  using (email = lower((select auth.jwt()->>'email')) or exists (
    select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

create policy members_read on public.group_members for select to authenticated
  using (private.is_group_member(group_id));
create policy members_insert on public.group_members for insert to authenticated
  with check (user_id = (select auth.uid()) and (
    exists(select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid()))
    or exists(select 1 from public.group_invitations i where i.group_id = group_id
      and i.email = lower((select auth.jwt()->>'email')))));
create policy members_delete on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists(
    select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

create policy tasks_read on public.tasks for select to authenticated
  using (private.is_group_member(group_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (creator_id = (select auth.uid()) and private.is_group_member(group_id));
create policy tasks_update on public.tasks for update to authenticated
  using (private.is_group_member(group_id) and (assignee_id = (select auth.uid()) or creator_id = (select auth.uid())))
  with check (private.is_group_member(group_id) and (assignee_id = (select auth.uid()) or creator_id = (select auth.uid())));
create policy tasks_delete on public.tasks for delete to authenticated
  using (creator_id = (select auth.uid()) and private.is_group_member(group_id));

create policy events_read on public.task_events for select to authenticated
  using (exists(select 1 from public.tasks t where t.id = task_id and private.is_group_member(t.group_id)));
create policy events_insert on public.task_events for insert to authenticated
  with check (actor_id = (select auth.uid()) and exists(
    select 1 from public.tasks t where t.id = task_id and t.status = status
      and private.is_group_member(t.group_id)));

create index on public.group_members(user_id);
create index on public.group_invitations(email);
create index on public.tasks(group_id, deadline);
create index on public.task_events(task_id, created_at desc);

alter publication supabase_realtime add table public.tasks;
alter publication supabase_realtime add table public.task_events;
