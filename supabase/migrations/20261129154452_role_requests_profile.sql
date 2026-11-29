-- A title is descriptive. Task-management access is a separate owner-granted capability.
create table public.role_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  member_id uuid not null,
  requested_role text not null check (length(btrim(requested_role)) between 1 and 60),
  wants_task_management boolean not null default false,
  status text not null default 'Pending' check (status in ('Pending','Approved','Declined')),
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  foreign key (group_id, member_id) references public.group_members(group_id,user_id) on delete cascade
);
create unique index role_requests_one_pending on public.role_requests(group_id,member_id)
  where status = 'Pending';
create index role_requests_group_status on public.role_requests(group_id,status,created_at desc);
alter table public.role_requests enable row level security;
revoke all on public.role_requests from anon, authenticated;
grant select on public.role_requests to authenticated;
create policy role_requests_read on public.role_requests for select to authenticated
  using (member_id = (select auth.uid()) or private.can_manage_group(group_id));

-- Direct client writes are deliberately unavailable; both operations validate the caller.
create function public.submit_role_request(
  p_group_id uuid, p_role text, p_wants_task_management boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); request_id uuid; clean_role text := btrim(coalesce(p_role,''));
begin
  if actor is null or not private.is_group_member(p_group_id) then
    raise exception 'Join the group before requesting a role';
  end if;
  if length(clean_role) not between 1 and 60 then
    raise exception 'Enter a role or title up to 60 characters';
  end if;
  insert into public.role_requests(group_id,member_id,requested_role,wants_task_management)
    values(p_group_id,actor,clean_role,coalesce(p_wants_task_management,false))
    on conflict (group_id,member_id) where status = 'Pending'
    do update set requested_role = excluded.requested_role,
      wants_task_management = excluded.wants_task_management, created_at = now()
    returning id into request_id;
  return request_id;
end;
$$;
revoke all on function public.submit_role_request(uuid,text,boolean) from public, anon;
grant execute on function public.submit_role_request(uuid,text,boolean) to authenticated;

create function public.review_role_request(p_request_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); request_row public.role_requests%rowtype; owner_id uuid;
begin
  if actor is null then raise exception 'Sign in to review roles'; end if;
  select * into request_row from public.role_requests where id = p_request_id for update;
  if not found or request_row.status <> 'Pending' then raise exception 'Pending request not found'; end if;
  select g.owner_id into owner_id from public.groups g where g.id = request_row.group_id;
  if not private.can_manage_group(request_row.group_id) then
    raise exception 'Only a group manager may review roles';
  end if;
  if request_row.wants_task_management and actor <> owner_id then
    raise exception 'Only the group owner may grant task-management access';
  end if;
  if coalesce(p_approve,false) then
    update public.group_members set role_label = request_row.requested_role,
      can_manage_tasks = case when request_row.wants_task_management then true else can_manage_tasks end
      where group_id = request_row.group_id and user_id = request_row.member_id;
  end if;
  update public.role_requests set status = case when coalesce(p_approve,false) then 'Approved' else 'Declined' end,
    reviewed_by = actor, reviewed_at = now() where id = p_request_id;
end;
$$;
revoke all on function public.review_role_request(uuid,boolean) from public, anon;
grant execute on function public.review_role_request(uuid,boolean) to authenticated;

alter publication supabase_realtime add table public.role_requests;
