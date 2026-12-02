# Shared backend and Google sign-in

## Fresh building pilot — 2 December 2026

- Applied `20261202111218_add_assignee_to_existing_task.sql` manually in the dedicated REGAN2 project. It clears a complaint's previous confirmation when a manager adds a new assignee. The frontend keeps existing assignments and starts each added member at Open. The signed-in production view showed the Add assignee picker; 29 frontend and five server tests plus the production build passed. A real two-account add-and-email flow remains to be observed.
- With the user's explicit confirmation, cleared all Task Tracker pilot accounts and records: 2 Auth users, 2 groups, 7 tasks, assignments, events, evidence metadata, invitations, role requests, email jobs and the three Storage files. Follow-up database counts were zero for all user-facing tables, both file buckets, and the outbox. The storage buckets, schema, OAuth configuration, Apps Script trigger and one private sender credential remain. New groups start with email off.
- The older verification notes below describe historical checks on data that has now been removed. CLI migration history remains unreconciled; do not run `supabase db push` until it is reconciled.

## Privacy and complaint review — 2 December 2026

- `20261202052528_complaint_privacy_and_review.sql` was applied manually in the REGAN2 Task Tracker SQL Editor. It limits ordinary members to assignments and complaints they filed; the owner and owner-granted task managers can read all group work. The same rule covers assignment rows, update events, evidence metadata, and private evidence files. It adds reporter confirmation/reopen with a required reason, and resets the reminder cycle on reopen.
- A rolled-back database probe created an assigned task, an unrelated task, and a complaint. An ordinary member saw the assigned task and their complaint, the owner saw all three, and a nonmember saw none. A second rolled-back probe confirmed a reporter could confirm and reopen a Done complaint with two review events and an Open assignment. A follow-up count found zero retained probe tasks.
- The React tests, build and hosting-contract tests passed locally. A resident's real phone onboarding, cross-account evidence read, assignment email delivery for the new building group, and meeting display still require a live pilot. Do not claim those checks passed from SQL probes alone.
- The migration was run through SQL Editor; CLI migration history is not reconciled. Do not run `supabase db push` against this project until history has been reconciled.

## Current state — 30 November 2026

- Dedicated Supabase project: `wyqxwzrevhvrdouwjorm` in REGAN2.
- The five migrations in `supabase/migrations/` were run in that project's SQL Editor. The complaint and role-request RPCs were confirmed present. An ordinary member called both inside rolled-back transactions, leaving no test complaint or role request.
- The sixth migration, `20261130024358_task_notes_and_assignee_handoff.sql`, was run in the SQL Editor on 30 November. It adds task note events, lets any group member leave a note, and lets the current assignee hand their assignment to another group member. The handoff resets status to Open and retains the event history. A metadata query confirmed the new column and both policies. Rolled-back SQL probes for a non-assignee note and an assignee handoff completed without an error; the verification note count remained zero afterwards. A full two-account browser handoff remains to be checked.
- The seventh migration, `20261130054133_role_request_limit.sql`, was run in the SQL Editor on 30 November. The RPC now permits one pending request per member and group, with at most three new requests in a rolling seven-day window. A membership row lock serializes simultaneous requests. A rolled-back SQL probe confirmed duplicate pending and fourth recent requests are rejected; a follow-up query found zero retained verification requests.
- The eighth migration, `20261130090304_meeting_schedule_and_member_locations.sql`, was run in the SQL Editor on 30 November. It adds Meeting as a task type, scheduled start/end timestamps, a security-invoker meeting creation RPC, and 80-character flat/building labels. A catalog query confirmed both timestamp columns and the RPC. An authenticated-owner SQL call created a meeting inside a rolled-back transaction; a follow-up count found zero retained verification meetings.
- Google Cloud project `task-tracker-516204` has a configured OAuth consent screen and web client. Google sign-in is enabled through Supabase and was verified with two accounts.
- Vercel project `loan-readiness/tasktracker` has the two browser-safe Supabase variables in **Production and Preview**. The clean production URL is `https://tasktracker-workspace.vercel.app/`. The requested `tasktracker.vercel.app` alias was already in use by another Vercel project.
- The feature branch preview was verified on 29 November 2026. `main` was deployed to the clean production URL on 30 November; a signed-in owner account showed the Members directory, role controls and the pending invitation there.
- Supabase's Site URL is set to `https://tasktracker-workspace.vercel.app/`. That URL and its path wildcard were added to the auth redirect allow list. The matching JavaScript origin was saved in the Google OAuth web client.
- The Supabase CLI has no access token, and the connected Supabase plugin currently cannot access this REGAN2 project. The SQL Editor runs have not been recorded in the CLI's migration history. Reconcile all eight applied migration versions against this exact project before any future `db push`, using the current CLI help and a verified project link.

## Google OAuth configuration

1. Google Auth Platform is configured in Google Cloud project `task-tracker-516204` with the **Task Tracker** app. Its publishing status is **Testing**. The Audience page initially showed zero test users on 30 November; the specifically invited account was added with the user's approval and appeared in the test-user list. Add each other pilot account as a test user before asking them to sign in; this can block invitations even when the database record exists.
2. The **Web application** OAuth client allows the clean production and earlier preview origins. Its authorized redirect URI is `https://wyqxwzrevhvrdouwjorm.supabase.co/auth/v1/callback` (with no trailing dot).
3. Supabase Authentication → Providers → Google is enabled. Keep the client secret only in Google Cloud and Supabase; it does not belong in Git, Vercel's public variables, or the browser bundle.
4. Supabase Authentication → URL Configuration has the clean production URL and earlier preview URLs allow-listed. If testing a later deployment with a new host, allow that exact URL too. The app uses Supabase PKCE and redirects back to the current origin with a trailing slash.
5. The Vite client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` locally, or Vercel's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Only the publishable key is used in browser code. Both public values are configured for Preview and Production.

## Verification

1. **Passed:** build, 15 component and model tests, four hosting-contract tests; branch preview deployed with the two public Supabase variables.
2. **Passed:** account A signed in, created a group, invited account B; B signed in and joined.
3. **Passed:** A assigned a task to B. B's already-open view received it without refresh. B changed Open → In progress and added a note; A's already-open view received both. B reloaded and the change persisted.
4. **Passed:** role controls are in Members, and the compact role-request section is in Profile. An ordinary member called the complaint and role-request endpoints in rolled-back transactions without gaining task-management access. Anonymous execution of role requests is denied. A member could read three group assignments but changed zero rows when trying to update an assignment belonging to the owner.
5. **Passed on production:** an existing owner Google account signed in through the clean URL and saw the two member accounts, pending invitation, and role controls in Members. Profile showed Role requests without the removed My role and member-management sections.
6. **Pending:** recipient sign-in and join with the newly allowed account, a full browser run of the complaint and role-request forms with the second account, an unrelated-account group-isolation check, and a shared 10 MB photo upload test.

## Functional limits

Invitations and role requests are database records; each pending invitation offers a preaddressed email draft that the owner must send manually. Role requests appear in Profile for the requester and are reviewed in Members by authorized people. The no-domain Gmail Apps Script pilot sends assignment email and is configured for quiet hours, but each fresh group must enable it and verify delivery. Due/overdue delivery and shared photo access for a new resident remain unverified. WhatsApp is not connected. The browser-local sample prototype stores its photos only in the browser.
