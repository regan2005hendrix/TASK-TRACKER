-- Private profile photos and shared evidence. Bucket size and MIME limits complement client checks.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('profile-photos','profile-photos',false,2097152,array['image/jpeg','image/png','image/webp']),
       ('task-evidence','task-evidence',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy profile_photos_insert on storage.objects for insert to authenticated
with check (bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy profile_photos_read on storage.objects for select to authenticated
using (bucket_id = 'profile-photos' and exists (
  select 1 from public.profiles p where p.avatar_path = name and private.shares_group(p.id)));
create policy profile_photos_delete on storage.objects for delete to authenticated
using (bucket_id = 'profile-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text);

create table public.task_evidence (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  group_id uuid not null,
  uploader_id uuid not null references auth.users(id),
  storage_path text not null unique,
  file_name text not null check (length(file_name) between 1 and 180),
  file_size integer not null check (file_size between 1 and 10485760),
  created_at timestamptz not null default now(),
  foreign key(task_id,group_id) references public.tasks(id,group_id) on delete cascade,
  check (split_part(storage_path,'/',1) = group_id::text
    and split_part(storage_path,'/',2) = task_id::text
    and split_part(storage_path,'/',3) = uploader_id::text)
);
alter table public.task_evidence enable row level security;
revoke all on public.task_evidence from anon, authenticated;
grant select, insert on public.task_evidence to authenticated;
create policy evidence_read on public.task_evidence for select to authenticated
  using (private.is_group_member(group_id));
create policy evidence_insert on public.task_evidence for insert to authenticated
  with check (uploader_id = (select auth.uid()) and private.is_group_member(group_id)
    and (private.can_manage_group(group_id) or exists (
      select 1 from public.task_assignments a where a.task_id = task_evidence.task_id
        and a.group_id = task_evidence.group_id and a.assignee_id = (select auth.uid()))));

create policy task_evidence_insert on storage.objects for insert to authenticated
with check (bucket_id = 'task-evidence'
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and exists(select 1 from public.tasks t
    where t.group_id::text = (storage.foldername(name))[1]
      and t.id::text = (storage.foldername(name))[2]
      and private.is_group_member(t.group_id)
      and (private.can_manage_group(t.group_id) or exists (
        select 1 from public.task_assignments a where a.task_id = t.id
          and a.assignee_id = (select auth.uid())))));
create policy task_evidence_read on storage.objects for select to authenticated
using (bucket_id = 'task-evidence' and exists (
  select 1 from public.task_evidence e
    where e.storage_path = name and private.is_group_member(e.group_id)));
create policy task_evidence_delete on storage.objects for delete to authenticated
using (bucket_id = 'task-evidence'
  and (storage.foldername(name))[3] = (select auth.uid())::text);

create index task_evidence_task_created on public.task_evidence(task_id,created_at desc);
alter publication supabase_realtime add table public.task_evidence;
