# Task Tracker

A universal task and complaint tracker for societies, clubs, and small teams. The goal is to reduce manual chasing through clear ownership, deadlines, and visible updates.

## Current milestone

The [shared preview](https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app/) runs from `feat/google-shared-tasks` with Google sign-in, Supabase storage, and group-scoped database access. The [stable URL](https://task-tracker-preview-five.vercel.app/) still runs the earlier browser-local prototype.

- Group owners invite people by Google account email. An invitation is saved in the app; the owner shares the app link separately.
- Owners grant task-management access in Settings. A typed title such as “Secretary” or “Electrician” does not grant access by itself.
- Owners and task managers assign one task or complaint to one or many group members. Each assignee changes only their own status.
- Ordinary members can submit complaints to the group owner, with an optional requested date.
- The task list supports search, status and Mine filters. Details show assignees, status history, progress notes and shared photos up to 10 MB.
- The member directory shows names, optional flat labels, roles and authorised phone numbers. Email is kept for invitations and manager-only account details, rather than beside task assignees.

Email reminders, automatic invitation email and WhatsApp are not connected. Quiet-hour settings in the browser-local prototype do not send notifications. The lantern photograph in that prototype is AI-generated illustrative imagery, not evidence of an actual repair.

## Run locally

Stable browser-local prototype: [Open Task Tracker](https://task-tracker-preview-five.vercel.app). Shared preview: [Open shared Task Tracker](https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app/). The two URLs currently run different versions.

Requires Node.js and npm. From `frontend/`:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://localhost:5173`. Build with `npm run build`; run interaction checks with `npm test`. The test command disables Node's experimental storage API so the simulated browser owns localStorage. The optional starter hosting-contract checks run with `npm run test:sites`.

## Stack and next milestone

The app uses React, Vite, Phosphor icons and plain CSS. The shared preview uses Supabase Auth, Postgres, row-level security, Storage and Realtime. No email worker has been implemented.

One notification channel is planned: email. Real sending needs a sender domain, provider configuration, and verified scheduled execution. WhatsApp is deferred and would use the official Business Platform.

## Shared account work in progress — 29 November 2026

The `feat/google-shared-tasks` branch is deployed at the shared preview URL above, but has not replaced the stable site. The database source is in `supabase/migrations/`. The migrations were run through the Supabase SQL Editor; the CLI migration history still needs reconciliation before any future `db push`.

Google OAuth and a live two-account sign-in, invite, task, status, note, realtime and reload check passed earlier on 29 November 2026. The newer complaint function was executed as an ordinary member inside a rolled-back transaction; its grants were verified and no test task remained. The current owner UI, Settings and Profile were checked live. A full browser run of the new complaint form using the second account and an unrelated-account group-isolation check are still pending.

See [shared backend setup](docs/SHARED_BACKEND_SETUP.md) for the exact remaining verification and integration steps.

## Verification

The shared branch build, 13 component and model tests, and four hosting-contract tests passed on 29 November 2026. See `docs/SHARED_BACKEND_SETUP.md` and `docs/CODEX_EVIDENCE.md` for further evidence and limits.

## Contest

Stages: Understand, Plan, Build, Test, Review, Document, Ship, Automate. Workshop: 28 November 2026. Stated deadline: one month later; exact cutoff time unconfirmed. The frontend preview is deployed; the [public repository](https://github.com/regan2005hendrix/TASK-TRACKER) contains the source; contest submission remains pending.

## Feedback implemented — 28 November 2026

The live preview defaults to Medium text size. Settings offers Small, Medium and Large, saved in this browser. Large matches the earlier type scale. New evidence photos accept JPG, PNG or WebP files up to 10 MB and are saved in this browser's IndexedDB; task details remain in localStorage. Browser storage capacity still varies by device. Existing photos stored in localStorage remain readable.
