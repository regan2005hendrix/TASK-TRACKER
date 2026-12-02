# Gmail email pilot

The user chose a no-domain pilot on 30 November 2026. Resend was signed in but cannot send normal member email without a verified domain. This pilot uses Google Apps Script `MailApp` under the connected Task Tracker Google account. Members will see that Gmail address as sender. The personal Gmail Apps Script quota is 100 recipients per day; this is a small-group pilot, not a 100-member meeting broadcast service.

## Current state — 30 November 2026

- Supabase migration `20261130100735_gmail_pilot_notifications.sql` was applied in SQL Editor. The settings/outbox tables and RLS were checked; an invalid sender token was rejected and the installed token passed an RPC check.
- The [Task Tracker Gmail Pilot Apps Script project](https://script.google.com/u/1/home/projects/1yFOoRKHvj2KbwvVMRhlJdztCoxqmBoHL0Au_vrvYVeP-BFdUF7bndpcF/edit) runs as `regan2005hendrix@gmail.com`, which is separate from the pilot group's owner account. Its three Script Properties are saved. Google send-mail access was authorized after the account owner reviewed Google's unverified-app warning.
- The Triggers page shows one time-based `sendTaskTrackerEmails` trigger; `installTaskTrackerTrigger` configures it for every 5 minutes.
- The sender's Gmail inbox received a `Task Tracker email pilot check` self-test and an `Assigned: Email pilot check` task email. The task email contained the group, title, deadline, and live app link. The private outbox showed `sent`, one attempt, and a recorded assignee response after the assignee marked the task Done and found it in Task history.
- A second assignment, `Quiet-hours email check`, was created with quiet hours temporarily set to **19:00–08:00 Asia/Kolkata**. At 19:29 local time the sender completed a run; the private outbox still showed `pending`, zero attempts, and no sent timestamp. After restoring **20:00–08:00**, a manual run sent the queued email once at 19:30. Gmail received it, and the outbox showed `sent` with one attempt. The assignee marked this task Done; the database showed Done and the restored hours.
- The **Task Tracker Test** group and its data were cleared on 2 December 2026 for a fresh pilot. The Apps Script trigger and database sender credential remain connected, but no group currently has email enabled. New groups default to off. Due-tomorrow and overdue sends have not yet been observed in their real time windows; their rules are implemented in the database function.

## Reproduce or rotate the setup

The sender account owner must enter the credential and approve Google's send-mail permission in the browser. Keep the credential out of Git, screenshots, and chat. The steps below are for another installation or token rotation; they are already complete for the current pilot.

1. Generate a random secret of at least 40 characters. Store it in a password manager. Do not use a personal password.
2. In Supabase SQL Editor, run `insert into private.mail_pilot_auth(singleton,secret) values (true,'SECRET_HERE') on conflict (singleton) do update set secret = excluded.secret;` with the generated secret. The `private` schema has no browser Data API grants.
3. In the Apps Script project's **Project Settings → Script Properties**, add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `TASK_TRACKER_MAIL_TOKEN`. The URL and publishable key are the existing values in the local frontend config; the token is the same secret from step 2. Do not use the Supabase service-role key.
4. In Apps Script, select `sendPilotSelfTest` and Run. Google will ask for permission to send email and make external requests. Approve only after reviewing the exact scopes. Verify the self-test email arrives in the sender account's inbox.
5. Select `installTaskTrackerTrigger` and Run. This creates one 5-minute trigger. In **Triggers**, verify one `sendTaskTrackerEmails` trigger exists.
6. In the live app, sign in as the actual owner of the pilot group, open **Group settings**, set quiet hours and time zone, then enable email notifications. The Google account used for the sender script may be a different account from the group owner. Create one disposable task assigned to the sender account. Run `sendTaskTrackerEmails` manually. Verify the sender account gets one assignment email and the private outbox shows `sent`. Update the task status, then verify the assignment's response marker is recorded.

## Behavior and limits

The database queues assignment emails on new assignment, handoff, and a reporter reopening a completed complaint. A 5-minute poll queues one due-tomorrow reminder and up to one overdue reminder per local day for an Open assignment that has not received an assignee status update or note. It checks current group membership, assignment, status, quiet hours, and recipient email before claiming a job. A completed or updated assignment stops reminders; a reopened complaint starts a fresh reminder cycle. Quiet hours defer sending; they do not erase a queued assignment message. Existing tasks were marked as already responded during migration so enabling the sender does not mail old work.

Each claimed job has a 10-minute lease and at most three attempts. A crash after Gmail accepts a message but before the database acknowledges it can cause a duplicate when the lease expires. Apps Script checks its remaining daily quota and claims no more than ten jobs per run. Invitation emails still use the manual draft link; WhatsApp remains unconnected. The shared task database remains the source of truth.

## Disable or rotate

Uncheck **Send email notifications** in each group's settings or remove the `sendTaskTrackerEmails` trigger. For a compromised token, generate a new one, update the private database row and Script Property, then run a self-test. Never commit or paste the token into a public issue.
