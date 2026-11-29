# Task Tracker

A universal task and complaint tracker for societies, clubs, and small teams. The goal is to reduce manual chasing through clear ownership, deadlines, and visible updates.

## Current milestone

The stable URL still runs the browser-local preview. A separate [Google sign-in and shared-task preview](https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app/) is available from the `feat/google-shared-tasks` branch.

- Create a task or complaint with details, one assignee, and deadline.
- Search and filter by status or tasks assigned to the sample current user.
- Change status directly on a row; changes create timestamped history entries.
- Expand details, record progress notes, and attach JPG/PNG/WebP photos up to 10 MB.
- Edit group name, type, and quiet-hour preferences locally.
- Changes persist in this browser's localStorage. Clearing browser data removes them. Photo storage is limited by browser quota.
- Sample members and identity are clearly labeled. There is no authentication, group isolation, real email delivery, or WhatsApp integration yet. Quiet hours do not trigger notifications.

The lantern photograph is AI-generated illustrative demo imagery, not evidence of an actual repair. Uploaded photos remain local to the browser in this milestone.

## Run locally

Stable browser-local preview: [Open Task Tracker](https://task-tracker-preview-five.vercel.app). Google sign-in and shared-task preview: [Open shared Task Tracker](https://task-tracker-preview-git-feat-google-shar-20b70b-loan-readiness.vercel.app/). The two URLs currently run different versions.

Requires Node.js and npm. From `frontend/`:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://localhost:5173`. Build with `npm run build`; run interaction checks with `npm test`. The test command disables Node's experimental storage API so the simulated browser owns localStorage. The optional starter hosting-contract checks run with `npm run test:sites`.

## Stack and next milestone

The app uses React, Vite, Phosphor icons and plain CSS. The shared preview uses Supabase Auth, Postgres, row-level security and Realtime. No Next.js backend or email worker has been implemented.

One notification channel is planned: email. Real sending needs a sender domain, provider configuration, and verified scheduled execution. WhatsApp is deferred and would use the official Business Platform.

## Shared account work in progress — 29 November 2026

The `feat/google-shared-tasks` branch adds a Google sign-in screen and a Supabase-backed workspace. Group creators can invite members by email; signed-in members can join, view shared tasks, change allowed statuses, add notes, and read status history. Task and history changes subscribe to Supabase Realtime. This branch is deployed at the shared preview URL above, but has not replaced the stable site.

The dedicated Supabase project has six new public tables, 19 row-level security policies, and realtime publication for tasks and task events. The migration source is in `supabase/migrations/20261129041258_shared_tasks.sql`. It was run through the Supabase SQL Editor; the CLI migration history still needs reconciliation before any future `db push`. Google OAuth and a live two-account sign-in, invite, task, status, note, realtime and reload check passed on 29 November 2026. A third unrelated account has not yet been used to check group isolation. Shared photo evidence and notifications are still pending; the local preview's photo storage does not become shared automatically.

See [shared backend setup](docs/SHARED_BACKEND_SETUP.md) for the exact remaining verification and integration steps.

## Verification

The shared branch build and nine component interaction tests passed on 29 November 2026. The live two-account check above verifies the core shared flow. See `design-qa.md` and `docs/CODEX_EVIDENCE.md` for further evidence and limits.

## Contest

Stages: Understand, Plan, Build, Test, Review, Document, Ship, Automate. Workshop: 28 November 2026. Stated deadline: one month later; exact cutoff time unconfirmed. The frontend preview is deployed; the [public repository](https://github.com/regan2005hendrix/TASK-TRACKER) contains the source; contest submission remains pending.

## Feedback implemented — 28 November 2026

The live preview defaults to Medium text size. Settings offers Small, Medium and Large, saved in this browser. Large matches the earlier type scale. New evidence photos accept JPG, PNG or WebP files up to 10 MB and are saved in this browser's IndexedDB; task details remain in localStorage. Browser storage capacity still varies by device. Existing photos stored in localStorage remain readable.
