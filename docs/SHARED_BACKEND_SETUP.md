# Shared backend and Google sign-in

## Current state — 29 November 2026

- Dedicated Supabase project: `wyqxwzrevhvrdouwjorm` in REGAN2.
- Database migration `20261129041258_shared_tasks.sql` was run in that project's SQL Editor. A read-only check returned six public tables, 19 RLS policies, and two tables in `supabase_realtime`.
- Google Cloud project `task-tracker-516204` has a configured OAuth consent screen and web client. Google sign-in is enabled through Supabase and was verified with two accounts.
- Vercel project `loan-readiness/task-tracker-preview` has the two browser-safe Supabase variables in **Production and Preview**. The public deployment still runs the browser-local app from `main`.
- The feature branch preview is `https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app/`; live sign-in and shared task updates were verified there on 29 November 2026.
- Supabase's Site URL is set to the stable public Task Tracker URL. Both that URL and the feature branch preview were added to the auth redirect allow list.
- The Supabase CLI has no access token, and the connected Supabase plugin currently cannot access this REGAN2 project. The SQL Editor run has not been recorded in the CLI's migration history. Before future `supabase db push`, use `supabase migration repair --status applied 20261129041258` against this exact project after checking the CLI's current help and project link.

## Google OAuth configuration

1. Google Auth Platform is configured in Google Cloud project `task-tracker-516204` with the **Task Tracker** app. The current test audience includes the two accounts used for live verification; add a pilot account as a test user before asking them to sign in.
2. The **Web application** OAuth client allows the stable and branch preview origins. Its authorized redirect URI is `https://wyqxwzrevhvrdouwjorm.supabase.co/auth/v1/callback` (with no trailing dot).
3. Supabase Authentication → Providers → Google is enabled. Keep the client secret only in Google Cloud and Supabase; it does not belong in Git, Vercel's public variables, or the browser bundle.
4. Supabase Authentication → URL Configuration already has the stable site URL and branch preview URL allow-listed. If testing a later deployment with a new host, allow that exact URL too. The app uses Supabase PKCE and redirects back to the current origin with a trailing slash.
5. The Vite client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` locally, or Vercel's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Only the publishable key is used in browser code. Both public values are configured for Preview and Production.

## Verification before replacing the stable browser-local preview

1. **Passed:** build and nine component tests; branch preview deployed with the two public Supabase variables.
2. **Passed:** account A signed in, created a group, invited account B; B signed in and joined.
3. **Passed:** A assigned a task to B. B's already-open view received it without refresh. B changed Open → In progress and added a note; A's already-open view received both. B reloaded and the change persisted.
4. **Pending:** confirm an unrelated signed-in account cannot read or change the group's tasks, and that a non-assignee/non-creator cannot change status.
5. **Pending:** inspect the final frontend bundle for secret or service keys and preserve the existing 10 MB photo workflow in shared storage before replacing the stable site.

## Functional limits

Invitations are database records; no invitation email is sent yet, so the group creator must share the app link separately. Shared photo evidence, reminder email, quiet-hour scheduling, and WhatsApp are not part of this milestone. The existing browser-local preview still accepts 10 MB photos, but those photos do not sync between accounts.
