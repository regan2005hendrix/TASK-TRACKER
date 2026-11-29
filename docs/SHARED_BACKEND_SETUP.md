# Shared backend and Google sign-in

## Current state — 29 November 2026

- Dedicated Supabase project: `wyqxwzrevhvrdouwjorm` in REGAN2.
- The five migrations in `supabase/migrations/` were run in that project's SQL Editor. The complaint and role-request RPCs were confirmed present. An ordinary member called both inside rolled-back transactions, leaving no test complaint or role request.
- Google Cloud project `task-tracker-516204` has a configured OAuth consent screen and web client. Google sign-in is enabled through Supabase and was verified with two accounts.
- Vercel project `loan-readiness/task-tracker-preview` has the two browser-safe Supabase variables in **Production and Preview**. The public deployment still runs the browser-local app from `main`.
- The feature branch preview is `https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app/`; live sign-in and shared task updates were verified there on 29 November 2026.
- Supabase's Site URL is set to the stable public Task Tracker URL. Both that URL and the feature branch preview were added to the auth redirect allow list.
- The Supabase CLI has no access token, and the connected Supabase plugin currently cannot access this REGAN2 project. The SQL Editor runs have not been recorded in the CLI's migration history. Reconcile all five applied migration versions against this exact project before any future `db push`, using the current CLI help and a verified project link.

## Google OAuth configuration

1. Google Auth Platform is configured in Google Cloud project `task-tracker-516204` with the **Task Tracker** app. The current test audience includes the two accounts used for live verification; add a pilot account as a test user before asking them to sign in.
2. The **Web application** OAuth client allows the stable and branch preview origins. Its authorized redirect URI is `https://wyqxwzrevhvrdouwjorm.supabase.co/auth/v1/callback` (with no trailing dot).
3. Supabase Authentication → Providers → Google is enabled. Keep the client secret only in Google Cloud and Supabase; it does not belong in Git, Vercel's public variables, or the browser bundle.
4. Supabase Authentication → URL Configuration already has the stable site URL and branch preview URL allow-listed. If testing a later deployment with a new host, allow that exact URL too. The app uses Supabase PKCE and redirects back to the current origin with a trailing slash.
5. The Vite client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` locally, or Vercel's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Only the publishable key is used in browser code. Both public values are configured for Preview and Production.

## Verification before replacing the stable browser-local preview

1. **Passed:** build, 14 component and model tests, four hosting-contract tests; branch preview deployed with the two public Supabase variables.
2. **Passed:** account A signed in, created a group, invited account B; B signed in and joined.
3. **Passed:** A assigned a task to B. B's already-open view received it without refresh. B changed Open → In progress and added a note; A's already-open view received both. B reloaded and the change persisted.
4. **Passed:** role controls are in Profile. An ordinary member called the complaint and role-request endpoints in rolled-back transactions without gaining task-management access. Anonymous execution of role requests is denied. A member could read three group assignments but changed zero rows when trying to update an assignment belonging to the owner.
5. **Pending:** a full browser run of the new complaint and role-request forms with the second account, an unrelated-account group-isolation check, and a shared 10 MB photo upload test before replacing the stable site.

## Functional limits

Invitations and role requests are database records; no automatic email is sent yet. The group creator must share the app link separately, and owners or task managers review role requests inside Profile. A sender provider and domain are needed for email delivery. Shared photo evidence is implemented in private Storage but awaits a full two-account upload/read check. Reminder email, quiet-hour scheduling and WhatsApp are not connected. The browser-local stable prototype still stores its photos only in the browser.
