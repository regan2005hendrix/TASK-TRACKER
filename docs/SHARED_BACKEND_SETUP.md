# Shared backend and Google sign-in

## Current state — 29 November 2026

- Dedicated Supabase project: `wyqxwzrevhvrdouwjorm` in REGAN2.
- Database migration `20261129041258_shared_tasks.sql` was run in that project's SQL Editor. A read-only check returned six public tables, 19 RLS policies, and two tables in `supabase_realtime`.
- Google Cloud project `task-tracker-516204` was created for this app. Its OAuth consent screen and web client have not been configured.
- Vercel project `loan-readiness/task-tracker-preview` has the two browser-safe Supabase variables in **Production and Preview**. The public deployment still runs the browser-local app from `main`.
- The feature branch preview is `https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app/`; it renders the Google sign-in screen.
- Supabase's Site URL is set to the stable public Task Tracker URL. Both that URL and the feature branch preview were added to the auth redirect allow list.
- The Supabase CLI has no access token, and the connected Supabase plugin currently cannot access this REGAN2 project. The SQL Editor run has not been recorded in the CLI's migration history. Before future `supabase db push`, use `supabase migration repair --status applied 20261129041258` against this exact project after checking the CLI's current help and project link.

## Google OAuth configuration

1. In Google Cloud project `task-tracker-516204`, configure Google Auth Platform with app name **Task Tracker**, an approved support contact, and an **External** audience. During testing, add only the intended pilot Google accounts as test users.
2. Create a **Web application** OAuth client. Add `https://task-tracker-preview-five.vercel.app` and `https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app` as authorized JavaScript origins. Use `https://wyqxwzrevhvrdouwjorm.supabase.co/auth/v1/callback` as the authorized redirect URI.
3. In Supabase Authentication → Providers → Google, enable Google and enter the web client's ID and secret. Keep the secret only in Google Cloud and Supabase; it does not belong in Git, Vercel's public variables, or the browser bundle.
4. Supabase Authentication → URL Configuration already has the stable site URL and branch preview URL allow-listed. If testing a later deployment with a new host, allow that exact URL too. The app uses Supabase PKCE and redirects back to the current origin with a trailing slash.
5. The Vite client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` locally, or Vercel's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Only the publishable key is used in browser code. Both public values are configured for Preview and Production.

## Verification gate before replacing the live preview

1. Build and run component tests.
2. Deploy the branch to a preview with its two public Supabase variables.
3. Sign in with one Google account, create a group, and invite a second Google account.
4. Sign in with the second account, join the group, and confirm both can see the same task.
5. Keep both accounts' task pages open. Change a status in the permitted account and confirm the other view changes without refreshing; verify actor and note in history. Repeat with a refresh to confirm persistence.
6. Confirm an unrelated signed-in account cannot read or change the group's tasks, and that a non-assignee/non-creator cannot change status.
7. Confirm the Google client secret and Supabase service/secret keys are absent from the built frontend. Only then promote the branch to the main deployment.

## Functional limits

Invitations are database records; no invitation email is sent yet, so the group creator must share the app link separately. Shared photo evidence, reminder email, quiet-hour scheduling, and WhatsApp are not part of this milestone. The existing browser-local preview still accepts 10 MB photos, but those photos do not sync between accounts.
