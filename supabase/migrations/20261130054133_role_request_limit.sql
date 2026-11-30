-- One pending request per member and group; at most three new requests in any
-- rolling seven-day window. Lock the membership row to serialize parallel RPCs.
create or replace function public.submit_role_request(
  p_group_id uuid, p_role text, p_wants_task_management boolean default false
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  request_id uuid;
  clean_role text := btrim(coalesce(p_role, ''));
  recent_count integer;
begin
  if actor is null then
    raise exception 'Sign in before requesting a role';
  end if;
  perform 1 from public.group_members
    where group_id = p_group_id and user_id = actor for update;
  if not found then
    raise exception 'Join the group before requesting a role';
  end if;
  if length(clean_role) not between 1 and 60 then
    raise exception 'Enter a role or title up to 60 characters';
  end if;
  if exists (
    select 1 from public.role_requests
    where group_id = p_group_id and member_id = actor and status = 'Pending'
  ) then
    raise exception 'You already have a pending role request. Wait for a review before sending another.';
  end if;
  select count(*) into recent_count from public.role_requests
    where group_id = p_group_id and member_id = actor
      and created_at > now() - interval '7 days';
  if recent_count >= 3 then
    raise exception 'You can send up to 3 role requests every 7 days. Please try again later.';
  end if;
  insert into public.role_requests(group_id, member_id, requested_role, wants_task_management)
    values(p_group_id, actor, clean_role, coalesce(p_wants_task_management, false))
    returning id into request_id;
  return request_id;
end;
$$;
revoke all on function public.submit_role_request(uuid,text,boolean) from public, anon;
grant execute on function public.submit_role_request(uuid,text,boolean) to authenticated;
