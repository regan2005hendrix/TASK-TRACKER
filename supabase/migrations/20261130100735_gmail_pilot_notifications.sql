-- Gmail pilot: database decides which messages are eligible. The scheduled
-- Apps Script can only claim/acknowledge jobs with a random secret stored in
-- private.mail_pilot_auth. No Google or database admin key reaches the browser.
create table public.group_email_settings (
  group_id uuid primary key references public.groups(id) on delete cascade,
  enabled boolean not null default false,
  quiet_start time not null default time '20:00',
  quiet_end time not null default time '08:00',
  time_zone text not null default 'Asia/Kolkata'
    check (time_zone in ('Asia/Kolkata', 'UTC'))
);
alter table public.group_email_settings enable row level security;
revoke all on public.group_email_settings from anon, authenticated;
grant select, insert, update(group_id, enabled, quiet_start, quiet_end, time_zone)
  on public.group_email_settings to authenticated;
create policy email_settings_read on public.group_email_settings for select to authenticated
  using (private.is_group_member(group_id));
create policy email_settings_insert on public.group_email_settings for insert to authenticated
  with check (exists (select 1 from public.groups g
    where g.id = group_id and g.owner_id = (select auth.uid())));
create policy email_settings_update on public.group_email_settings for update to authenticated
  using (exists (select 1 from public.groups g
    where g.id = group_id and g.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.groups g
    where g.id = group_id and g.owner_id = (select auth.uid())));

create table private.mail_pilot_auth (
  singleton boolean primary key default true check (singleton),
  secret text not null check (length(secret) >= 40)
);
alter table private.mail_pilot_auth enable row level security;
revoke all on private.mail_pilot_auth from public, anon, authenticated;

create table private.mail_pilot_jobs (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  group_id uuid not null references public.groups(id) on delete cascade,
  assignment_id uuid not null references public.task_assignments(id) on delete cascade,
  assignee_id uuid not null references auth.users(id),
  kind text not null check (kind in ('assigned', 'upcoming', 'overdue')),
  state text not null default 'pending' check (state in ('pending','claimed','sent','failed')),
  attempts integer not null default 0,
  claimed_until timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table private.mail_pilot_jobs enable row level security;
create index mail_pilot_jobs_pending on private.mail_pilot_jobs(state, created_at);
revoke all on private.mail_pilot_jobs from public, anon, authenticated;

alter table public.task_assignments
  add column reminder_reset_at timestamptz not null default now(),
  add column responded_at timestamptz;
-- Existing assignments predate notification opt-in; do not remind for them.
update public.task_assignments set responded_at = now();

create function private.track_reminder_response() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee_id is distinct from old.assignee_id then
    new.reminder_reset_at := now();
    new.responded_at := null;
  elsif new.status is distinct from old.status then
    new.responded_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.track_reminder_response() from public;
create trigger assignments_reminder_state before update on public.task_assignments
  for each row execute function private.track_reminder_response();

create function private.mark_note_response() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.event_type = 'note' then
    update public.task_assignments a set responded_at = now()
      where a.id = new.assignment_id and a.assignee_id = new.actor_id;
  end if;
  return new;
end;
$$;
revoke all on function private.mark_note_response() from public;
create trigger events_note_response after insert on public.task_events
  for each row execute function private.mark_note_response();

create function private.queue_assignment_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id then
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
revoke all on function private.queue_assignment_email() from public;
create trigger assignments_queue_email after insert or update of assignee_id on public.task_assignments
  for each row execute function private.queue_assignment_email();

-- The only anonymous entry points require a long random token. Neither
-- function accepts a recipient or message from the caller.
create function public.claim_pilot_emails(p_token text, p_limit integer default 10)
returns table(job_id uuid, recipient text, subject text, body text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.mail_pilot_auth c
    where c.singleton and c.secret = p_token) then
    raise exception 'Invalid mail pilot token';
  end if;
  if p_limit < 1 or p_limit > 20 then
    raise exception 'Limit must be between 1 and 20';
  end if;

  insert into private.mail_pilot_jobs(event_key, group_id, assignment_id, assignee_id, kind)
  select 'upcoming:' || a.id::text || ':' || a.reminder_reset_at::text,
    a.group_id, a.id, a.assignee_id, 'upcoming'
  from public.task_assignments a
  join public.tasks t on t.id = a.task_id
  join public.group_email_settings s on s.group_id = a.group_id
  where s.enabled and a.status = 'Open' and a.responded_at is null
    and t.deadline = (now() at time zone s.time_zone)::date + 1
    and exists (select 1 from public.group_members m
      where m.group_id = a.group_id and m.user_id = a.assignee_id)
  on conflict (event_key) do nothing;

  insert into private.mail_pilot_jobs(event_key, group_id, assignment_id, assignee_id, kind)
  select 'overdue:' || a.id::text || ':' || (now() at time zone s.time_zone)::date::text
    || ':' || a.reminder_reset_at::text,
    a.group_id, a.id, a.assignee_id, 'overdue'
  from public.task_assignments a
  join public.tasks t on t.id = a.task_id
  join public.group_email_settings s on s.group_id = a.group_id
  where s.enabled and a.status = 'Open' and a.responded_at is null
    and t.deadline < (now() at time zone s.time_zone)::date
    and exists (select 1 from public.group_members m
      where m.group_id = a.group_id and m.user_id = a.assignee_id)
  on conflict (event_key) do nothing;

  return query
  with picked as (
    select j.id from private.mail_pilot_jobs j
    join public.task_assignments a on a.id = j.assignment_id
      and a.assignee_id = j.assignee_id and a.group_id = j.group_id
    join public.tasks t on t.id = a.task_id
    join public.group_email_settings s on s.group_id = j.group_id and s.enabled
    join public.group_members m on m.group_id = j.group_id and m.user_id = j.assignee_id
    join public.profiles p on p.id = j.assignee_id
    where (j.state = 'pending' or (j.state = 'claimed' and j.claimed_until < now()))
      and j.attempts < 3 and a.status <> 'Done'
      and a.reminder_reset_at <= j.created_at
      and (j.kind = 'assigned' and a.responded_at is null
        or j.kind <> 'assigned' and a.status = 'Open' and a.responded_at is null)
      and (s.quiet_start = s.quiet_end or
        (s.quiet_start < s.quiet_end and
          (now() at time zone s.time_zone)::time not between s.quiet_start and s.quiet_end) or
        (s.quiet_start > s.quiet_end and not (
          (now() at time zone s.time_zone)::time >= s.quiet_start or
          (now() at time zone s.time_zone)::time < s.quiet_end)))
    order by j.created_at
    limit p_limit for update of j skip locked
  ), claimed as (
    update private.mail_pilot_jobs j set state = 'claimed',
      attempts = attempts + 1, claimed_until = now() + interval '10 minutes'
    from picked where j.id = picked.id returning j.*
  )
  select c.id, p.email,
    case c.kind when 'assigned' then 'Assigned: ' || t.title
      when 'upcoming' then 'Due tomorrow: ' || t.title
      else 'Overdue: ' || t.title end,
    'Group: ' || g.name || E'\nTask: ' || t.title ||
    case when t.kind = 'Meeting' then E'\nMeeting: ' ||
      to_char(t.meeting_start_at at time zone s.time_zone, 'DD Mon YYYY HH24:MI') ||
      '–' || to_char(t.meeting_end_at at time zone s.time_zone, 'HH24:MI') ||
      ' (' || s.time_zone || ')'
    else E'\nDeadline: ' || coalesce(t.deadline::text, 'No date') end ||
    E'\n\nOpen Task Tracker: https://tasktracker-workspace.vercel.app/\n' ||
    'Update your task there to stop reminders.'
  from claimed c
  join public.task_assignments a on a.id = c.assignment_id
  join public.tasks t on t.id = a.task_id
  join public.groups g on g.id = c.group_id
  join public.group_email_settings s on s.group_id = c.group_id
  join public.profiles p on p.id = c.assignee_id;
end;
$$;
revoke all on function public.claim_pilot_emails(text,integer) from public, authenticated;
grant execute on function public.claim_pilot_emails(text,integer) to anon;

create function public.finish_pilot_email(p_token text, p_job_id uuid, p_sent boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.mail_pilot_auth c
    where c.singleton and c.secret = p_token) then
    raise exception 'Invalid mail pilot token';
  end if;
  update private.mail_pilot_jobs j set
    state = case when p_sent then 'sent'
      when j.attempts >= 3 then 'failed' else 'pending' end,
    sent_at = case when p_sent then now() else null end,
    claimed_until = null
    where j.id = p_job_id and j.state = 'claimed';
end;
$$;
revoke all on function public.finish_pilot_email(text,uuid,boolean) from public, authenticated;
grant execute on function public.finish_pilot_email(text,uuid,boolean) to anon;
