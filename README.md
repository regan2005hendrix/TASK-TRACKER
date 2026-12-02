# Task Tracker

A task, complaint, and meeting tracker for societies, clubs, and small teams. A group can assign work, follow deadlines, schedule meetings, and see each assignee's updates without chasing messages.

## Live app

**[Open Task Tracker](https://tasktracker-workspace.vercel.app/)** · [Source repository](https://github.com/regan2005hendrix/TASK-TRACKER)

Sign in with Google. The group owner creates a group and saves invitations for specific Google account email addresses. In **Members → Pending invitations**, open each email draft and press **Send** in your mail app. The invited person signs in with that exact Google account and chooses **Join group**. Automatic invitation email delivery is not configured. While the Google OAuth app is in Testing, each pilot account must also be added as a test user in Google Cloud. Follow the [building pilot walkthrough](docs/BUILDING_PILOT.md) before inviting a whole building.

## Current features

- Owners and task managers create tasks or complaints with deadlines, or meetings with a date and start/end time, and assign one or several group members. Ordinary members can submit complaints to the owner. Meeting times display in each viewer's local time zone.
- Each assignee changes only their own status: Open, In progress, Blocked, or Done. An ordinary member can read assigned work and complaints they filed; the owner and members with owner-granted task-management access can read all group work. This rule is enforced by database policies for tasks, assignments, updates and evidence. The current assignee or a task manager may reassign work; the handoff resets status to Open and remains in history. A manager can instead add another assignee while keeping the original person. The new assignment starts Open, bringing a completed task back to the active list. Notes and photos are visible only to people who can access that task.
- The default list shows active tasks, ordered by deadline. A task moves to Task history when every assignee is Done. A completed complaint stays active until its reporter confirms the fix. The reporter can instead select **Still not fixed**, provide a reason, and reopen the assignments. Earlier updates remain in history. Search, status and Mine filters work within each view. Evidence photos may be up to 10 MB.
- Members shows the directory, optional flat/building locations beneath names beside titles, phone numbers, pending invitations, and owner/manager role controls beside each member. A Back to tasks button sits above the Members heading. Duplicate names remain separate accounts and show identity hints to managers.
- Profile has personal details, a compact **Role requests** section, and Sign out. Members can request a title or task-management access. Only the owner can grant task-management access. Settings holds text size and installation guidance.
- Role requests allow one pending request at a time and up to three new requests in any rolling seven-day window. The Members directory shows a person's title without access labels or account IDs; access remains editable in the member dialog. Assignees can choose **Reassign…** from their status menu. Application notices clear after five seconds.
- The site is installable as a Progressive Web App. **Settings → Install Task Tracker** offers an install button when the browser provides one and shows phone installation steps otherwise. The installed app uses the same online workspace; offline task editing and push notifications are not implemented.

The no-domain Gmail email pilot is live for **Task Tracker Test**. A Google Apps Script sender checks the database every 5 minutes for assignment, due-tomorrow and overdue email jobs. The group uses 20:00–08:00 quiet hours in Asia/Kolkata. On 30 November 2026, a self-test and assignment email reached the sender account. A second assignment stayed queued during a temporary quiet period and sent once after the normal hours were restored. Both test tasks were marked Done by the assignee and moved to Task history. The future due/overdue reminder schedule has not yet been observed end to end. New groups default to email off until their owner enables it. See [Gmail pilot setup and limits](docs/GMAIL_PILOT.md). Invitation and role-request emails still use manual drafts; WhatsApp is not connected.

A separate **Slack** pilot group and a **Task Tracker Assistant** Slack app have been created. The app needs BOMBAYDC workspace approval before installation. Signed Slack event intake and Done-thread reply code is prepared, and its server-only database tables are installed. It is **not live automation** until app installation, server credentials, deployment, and an end-to-end test are complete. See [Slack pilot setup](docs/SLACK_PILOT.md). The earlier #taask-tracker message and reply were a manual destination test.

## Install on a phone

Open the [live app](https://tasktracker-workspace.vercel.app/) in your phone browser and sign in. In **Settings → Install Task Tracker**, use **Install app** if it appears. On Android, the browser menu may offer **Install app** or **Add to Home screen**. On iPhone, use **Share → Add to Home Screen**. The app icon opens Task Tracker without the usual browser address bar. Shared tasks still need an internet connection.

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
