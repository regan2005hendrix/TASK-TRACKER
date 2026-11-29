# Task Tracker

A universal task and complaint tracker for societies, clubs, and small teams. The goal is to reduce manual chasing through clear ownership, deadlines, and visible updates.

## Current milestone

Interactive frontend built from the user-selected amber/lilac/cream mockup. **This is a browser-local preview, not a shared production service.**

- Create a task or complaint with details, one assignee, and deadline.
- Search and filter by status or tasks assigned to the sample current user.
- Change status directly on a row; changes create timestamped history entries.
- Expand details, record progress notes, and attach JPG/PNG/WebP photos up to 1 MB.
- Edit group name, type, and quiet-hour preferences locally.
- Changes persist in this browser's localStorage. Clearing browser data removes them. Photo storage is limited by browser quota.
- Sample members and identity are clearly labeled. There is no authentication, group isolation, real email delivery, or WhatsApp integration yet. Quiet hours do not trigger notifications.

The lantern photograph is AI-generated illustrative demo imagery, not evidence of an actual repair. Uploaded photos remain local to the browser in this milestone.

## Run locally

Hosted preview: [Open Task Tracker](https://task-tracker-preview-five.vercel.app). Deployed to the new Vercel project `task-tracker-preview` on 28 November 2026. Data is still saved only in each browser; the preview does not share tasks between users or devices.

Requires Node.js and npm. From `frontend/`:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://localhost:5173`. Build with `npm run build`; run interaction checks with `npm test`. The test command disables Node's experimental storage API so the simulated browser owns localStorage. The optional starter hosting-contract checks run with `npm run test:sites`.

## Stack and next milestone

This design milestone uses the Product Design React/Vite starter and Phosphor icons with plain CSS design tokens. It differs from the earlier proposed Next.js/TypeScript production stack; no Next.js backend has been implemented. Retain the approved interface when establishing the shared backend, with Supabase Auth/Postgres/Storage and a protected scheduled email worker. Reassess Next.js at that integration step rather than presenting the preview as that stack.

One notification channel is planned: email. Real sending needs a sender domain, provider configuration, and verified scheduled execution. WhatsApp is deferred and would use the official Business Platform.

## Verification

Production build and five component interaction tests passed on 28 November 2026. See `design-qa.md` for the current visual verification limit and `docs/CODEX_EVIDENCE.md` for lifecycle evidence. Build success is not proof of a rendered visual match or live multiuser functionality.

## Contest

Stages: Understand, Plan, Build, Test, Review, Document, Ship, Automate. Workshop: 28 November 2026. Stated deadline: one month later; exact cutoff time unconfirmed. The frontend preview is deployed; the [public repository](https://github.com/regan2005hendrix/TASK-TRACKER) contains the source; contest submission remains pending.

## Feedback implemented — 28 November 2026

The live preview defaults to Medium text size. Settings offers Small, Medium and Large, saved in this browser. Large matches the earlier type scale. New evidence photos accept JPG, PNG or WebP files up to 10 MB and are saved in this browser's IndexedDB; task details remain in localStorage. Browser storage capacity still varies by device. Existing photos stored in localStorage remain readable.
