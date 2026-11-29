-- Members may submit a complaint to the group owner without task-management access.
-- A task still needs a deadline; a complaint may leave the requested date open.
alter table public.tasks alter column deadline drop not null;
alter table public.tasks add constraint task_deadline_required check (kind = 'Complaint' or deadline is not null);

create function public.submit_group_complaint(
  p_group_id uuid, p_title text, p_details text, p_deadline date default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  owner uuid;
  complaint_id uuid;
  clean_title text := btrim(coalesce(p_title, ''));
  clean_details text := btrim(coalesce(p_details, ''));
begin
  if actor is null or not private.is_group_member(p_group_id) then
    raise exception 'Join the group before submitting a complaint';
  end if;
  if length(clean_title) not between 1 and 120 or length(clean_details) > 2000 then
    raise exception 'Enter a title up to 120 characters and details up to 2000 characters';
  end if;
  select g.owner_id into owner from public.groups g where g.id = p_group_id;
  if owner is null then raise exception 'Group not found'; end if;

  insert into public.tasks(group_id,title,details,kind,assignee_id,creator_id,deadline,status)
    values(p_group_id,clean_title,clean_details,'Complaint',owner,actor,p_deadline,'Open')
    returning id into complaint_id;
  insert into public.task_assignments(task_id,group_id,assignee_id)
    values(complaint_id,p_group_id,owner);
  return complaint_id;
end;
$$;
revoke all on function public.submit_group_complaint(uuid,text,text,date) from public;
revoke all on function public.submit_group_complaint(uuid,text,text,date) from anon;
grant execute on function public.submit_group_complaint(uuid,text,text,date) to authenticated;

-- The complainant may attach a photo to their own complaint. Everyone else
-- retains the existing assignee/manager access rules.
drop policy evidence_insert on public.task_evidence;
create policy evidence_insert on public.task_evidence for insert to authenticated
with check (uploader_id = (select auth.uid()) and private.is_group_member(group_id)
  and (private.can_manage_group(group_id)
    or exists(select 1 from public.task_assignments a
      where a.task_id = task_evidence.task_id and a.group_id = task_evidence.group_id
        and a.assignee_id = (select auth.uid()))
    or exists(select 1 from public.tasks t
      where t.id = task_evidence.task_id and t.group_id = task_evidence.group_id
        and t.kind = 'Complaint' and t.creator_id = (select auth.uid()))));

drop policy task_evidence_insert on storage.objects;
create policy task_evidence_insert on storage.objects for insert to authenticated
with check (bucket_id = 'task-evidence'
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and exists(select 1 from public.tasks t
    where t.group_id::text = (storage.foldername(name))[1]
      and t.id::text = (storage.foldername(name))[2]
      and private.is_group_member(t.group_id)
      and (private.can_manage_group(t.group_id)
        or t.kind = 'Complaint' and t.creator_id = (select auth.uid())
        or exists(select 1 from public.task_assignments a
          where a.task_id = t.id and a.assignee_id = (select auth.uid())))));
