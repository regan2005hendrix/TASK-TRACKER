-- Adding an assignee to a confirmed complaint starts another review cycle.
-- Existing assignment INSERT policy already restricts this to group managers.
create function private.clear_complaint_confirmation_on_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks t set complaint_confirmed_at = null
    where t.id = new.task_id and t.kind = 'Complaint'
      and t.complaint_confirmed_at is not null;
  return new;
end;
$$;
revoke all on function private.clear_complaint_confirmation_on_insert() from public;
create trigger assignments_insert_clear_complaint_confirmation
after insert on public.task_assignments for each row
execute function private.clear_complaint_confirmation_on_insert();
