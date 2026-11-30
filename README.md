# Task Tracker

A task, complaint, and meeting tracker for societies, clubs, and small teams. A group can assign work, follow deadlines, schedule meetings, and see each assignee's updates without chasing messages.

## Live app

**[Open Task Tracker](https://tasktracker-workspace.vercel.app/)** · [Source repository](https://github.com/regan2005hendrix/TASK-TRACKER)

Sign in with Google. The group owner creates a group and saves invitations for specific Google account email addresses. In **Members → Pending invitations**, open each email draft and press **Send** in your mail app. The invited person signs in with that exact Google account and chooses **Join group**. Automatic email delivery is not configured yet. While the Google OAuth app is in Testing, each pilot account must also be added as a test user in Google Cloud.

## Current features

- Owners and task managers create tasks or complaints with deadlines, or meetings with a date and start/end time, and assign one or several group members. Ordinary members can submit complaints to the owner. Meeting times display in each viewer's local time zone.
- Each assignee changes only their own status: Open, In progress, Blocked, or Done. Other group members can see the task and its updates. The current assignee or a task manager may reassign it to another member; the handoff resets status to Open and remains in history. Group members can leave notes visible to the group.
- The default list shows active tasks, ordered by deadline. A task moves to Task history when every assignee is Done. Search, status and Mine filters work within each view. Details show assignees and status updates. The Evidence section holds group-visible notes and photos up to 10 MB.
- Members shows the directory, optional flat/building locations beneath names beside titles, phone numbers, pending invitations, and owner/manager role controls beside each member. A Back to tasks button sits above the Members heading. Duplicate names remain separate accounts and show identity hints to managers.
- Profile has personal details, a compact **Role requests** section, and Sign out. Members can request a title or task-management access. Only the owner can grant task-management access. Settings holds text size only.
- Role requests allow one pending request at a time and up to three new requests in any rolling seven-day window. The Members directory shows a person's title without access labels or account IDs; access remains editable in the member dialog. Assignees can choose **Reassign…** from their status menu. Application notices clear after five seconds.

The no-domain Gmail email pilot is being connected. The database outbox, quiet-hour controls, and Google Apps Script sender code exist, but sender credentials, Google authorization, the time trigger, and a delivery test are still pending. Email is **off by default**. See [Gmail pilot setup](docs/GMAIL_PILOT.md). Invitation and role-request emails still use manual drafts; WhatsApp is not connected.

## Run locally

Requires Node.js and npm. From `frontend/`:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local` to run the shared workspace. Without them, the app displays a browser-local sample prototype. Build with `npm run build`; run interaction checks with `npm test` and hosting-contract checks with `npm run test:sites`.

## Stack and deployment

React, Vite, Phosphor icons, plain CSS, Supabase Auth/Postgres/Storage/Realtime, and Vercel. The production branch is `main`; the Vercel project is named `tasktracker`. The database migrations are in `supabase/migrations/`. They were applied in Supabase SQL Editor; CLI migration history still needs reconciliation before any future `db push`. See [shared backend setup](docs/SHARED_BACKEND_SETUP.md) for configuration, checks, and limits.

## Contest

Stages: Understand, Plan, Build, Test, Review, Document, Ship, Automate. Workshop: 28 November 2026. The exact submission cutoff is unconfirmed. See [Codex evidence](docs/CODEX_EVIDENCE.md) for the build record. The contest submission itself remains pending.

The illustrative lantern photo in the browser-local sample is AI-generated, not evidence of a real repair.
