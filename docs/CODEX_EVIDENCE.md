# Codex Evidence Pack — working log

Record actual work as it happens. Do not fabricate model settings, tests, commits, or participant feedback.

## Understand — 28 November 2026

- Inspected the initially empty workspace and available development commands.
- Read the official challenge page and linked submission form; confirmed the eight stages and rubric.
- Discussed the task-tracker hypothesis and selected friends/college-club coordination as the pilot direction. Recruitment and validation remain pending.
- Produced PROJECT_BRIEF.md and docs/UNDERSTAND.md.
- Capabilities used: shell inspection, web research, local document editing.
- Model/reasoning setting: not independently verified for this session; do not infer from available model names.
- Verification: official requirements checked; no application exists and no application tests have run.

## Remaining stages

## Plan and Build — 28 November 2026

- User selected the amber/lilac/cream design after reviewing visual alternatives and requested implementation.
- Applied Product Design image-to-code and image-generation guidance. An asset subagent generated a sample lantern photo; application code was implemented by the primary agent.
- Created React/Vite interactive frontend using the bundled design starter, Phosphor icons and plain CSS. This differs from the proposed Next.js production stack; see README.
- Implemented browser-local tasks/complaints, assignment, deadline, filters, status history, progress notes, photos and group preferences.
- Core implementation artifacts: frontend/src/App.jsx and frontend/src/styles.css.
- Production build passed. Browser verification was denied by a saved permission after user approval; no alternate browser workaround used. Design QA remains blocked.
- No authentication, shared database, real reminder sending or deployment exists yet. Pilot group still requires validation.
- Model and reasoning configuration: not independently verified; no invented model-use record.

## Test, Review, Document, Ship, Automate

Component interaction tests and setup documentation were added during the frontend milestone. All four component tests passed: creation and remount persistence, direct status/history updates, combined filters with empty recovery, and progress-note/status saving. Initial test attempts failed because Node's storage global shadowed simulated-browser storage; the tests now explicitly use a JSDOM Storage instance. Production build passed. These are component tests, not browser visual checks. Full review, visual verification and automation remain pending; do not mark the lifecycle complete.

## Ship — frontend preview, 28 November 2026

- User requested a new Vercel project and deployment to view the preview.
- Created `task-tracker-preview` in the LOAN READINESS team using authenticated Vercel CLI after the connector returned an access error.
- Added `frontend/vercel.json` for the Vite build and `dist/client` output. Local environment files and Vercel link metadata are excluded from Git.
- Deployment `dpl_F9QpAKrWL3nNU4jSrP6YtXRJeDWA` reports Ready. Vercel assigned the first deployment the production target.
- Preview: https://task-tracker-preview-five.vercel.app
- Public HTML returned HTTP 200 with the correct application title. Rendered browser verification remains outstanding.
- This deployment hosts the browser-local frontend only; it does not add authentication, shared storage or email delivery.

## Design feedback and redeployment — 28 November 2026

- User reported oversized typography and the 1 MB image limit from the hosted preview.
- Set Medium as the default text scale and added Small/Medium/Large in Settings, persisted with local preferences.
- Increased accepted image size to 10 MB. New photo blobs use IndexedDB; metadata remains in the local task record. Existing inline photos remain compatible.
- Production build and four existing component tests passed. Image persistence was not exercised in a browser here.

## Settings and status color revision — 28 November 2026

- Split Group settings (group name/type) from Settings (text size/quiet hours).
- Added a visible mobile Settings gear beside the group selector.
- Darkened Done to green and Blocked to red with white labels.
- Build and five component tests passed, including the distinct settings flow. Browser visual verification remains outstanding.

## Integration check � 29 November 2026

- Confirmed dedicated Supabase project `wyqxwzrevhvrdouwjorm` displays the Task Tracker GitHub repository and the `task-tracker-preview` Vercel connection.
- Published the existing frontend and documentation to the public GitHub repository, preserving its initial commit history.
- Connected Vercel to that repository on `main`; set the project root to `frontend` and verified Vite build settings.
- The deployed site still uses browser-local task data. Google provider configuration, shared tables, access policies, photo storage and two-account testing remain pending.

## Google sign-in and shared data work — 29 November 2026

- Created branch `feat/google-shared-tasks`, Supabase PKCE client, signed-in React workspace, group invites, shared tasks, status history, and realtime subscriptions.
- Added a versioned SQL migration with six tables, 19 RLS policies, and realtime publication for tasks and task events. Ran it in the dedicated Task Tracker Supabase project's SQL Editor. A read-only count query confirmed all six tables, 19 policies, and both publication entries. CLI migration history still needs reconciliation.
- Added a mocked two-account test: a status change persists across sessions and reaches an already-open second view through a simulated realtime callback. This does not prove the live OAuth or websocket flow.
- Created an isolated Google Cloud project `task-tracker-516204`. Consent screen, OAuth client, and Supabase Google provider are not yet configured.
- Vercel project inspection confirmed GitHub `main` is the production branch. Added the two browser-safe Supabase variables to Preview as Config values; secret and service-role keys remain server-only.
- Kept the live deployment on the browser-local build pending a real two-account check. Shared photo evidence and notifications remain future work.
- Pushed commit `7334495` on the feature branch. Vercel reported its branch deployment Ready, and the browser showed the Google sign-in screen. Set Supabase Site URL to the stable Task Tracker URL and added the exact feature preview and stable URL to the redirect allow list.
- A read-only REST request with only the publishable key returned HTTP 401 and `permission denied for table tasks`, confirming anonymous users cannot read the task table through the Data API. Authenticated group isolation still needs a real-account test.

## Live two-account test — 29 November 2026

- After correcting Google's callback URI, two different Google accounts signed in to the branch preview in independent browser sessions.
- Account A created a group and invited account B. The invitation was saved, and account B joined it. A frontend bug showed an error after the save because the form event was used after an asynchronous request; the branch now captures the form before awaiting and has a regression test.
- Account A assigned a task to B. B's already-open task list showed the new task without refreshing. B changed its status from Open to In progress; A's already-open list and status history updated. B added a progress note; A saw it without refreshing. B reloaded and the status and history persisted.
- Identical Google display names made the two members ambiguous. The branch now shows email addresses where names collide and always shows email in the assignee selector. A mobile CSS rule that hid Settings in the shared version was also corrected.
- The shared branch build and nine component interaction tests pass. This does not verify shared photo evidence, email reminders, or isolation against a third unrelated account. The stable public URL still runs the browser-local version.

## Main release and invitation review — 30 November 2026

- Moved member role and task-management controls to the Members directory, removed the “My role in…” and management roster sections from Profile, and retained the compact Role requests section there. The live owner session showed this layout.
- Found that saving a group invitation did not send an email. Pending invitations now offer a preaddressed draft with the exact recipient, clean app URL, and sign-in/join instructions. The owner must press Send in their email app. Automatic email delivery and reminders remain unimplemented because no sender provider or verified sender domain is configured.
- Google OAuth remained in Testing. With the user's approval, added the specific invited address from their screenshot as a test user; Google Cloud then showed one test user. The recipient's own sign-in and join are not yet verified.
- Renamed the existing Vercel project to `tasktracker`. The exact alias `tasktracker.vercel.app` was already in use elsewhere, so assigned `https://tasktracker-workspace.vercel.app/`. Updated Supabase Site URL and redirect allow list and Google OAuth origin for this host.
- Fast-forwarded and pushed `main` to commit `a325203`. Vercel deployment `dpl_JCZy6YziQRTexvYhWQZZhWfj7pHb` reported Ready with the clean alias. The production page showed Google sign-in; an existing owner account signed in and saw the Members directory, role controls, and pending invitation.
- Local verification: build passed; 15 component/model tests and four hosting-contract tests passed. Shared 10 MB evidence upload, third-account isolation, and recipient delivery/join have not been verified on production.

## Active tasks, notes, and handoff — 30 November 2026

- User reported that Done tasks cluttered the active list, a status menu showed unreadable choices, the Members back button was below invitations, and a plumber needed to leave a note and hand work to an electrician.
- Added Active tasks / Task history views. A task appears in history only when every assignee is Done; active tasks sort by deadline. Added a group-visible Leave a note action and a Reassign dialog for the current assignee or a task manager. The handoff resets the assignment to Open and preserves earlier events.
- In the signed-in production page before this release, Profile showed only Role requests and Sign out, and role editing was already in Members. The user-provided screenshot showing Manage member roles in Profile was from an older page state. The new version moves Back to tasks above the Members heading and puts edit controls beside phone numbers.
- The sixth SQL migration was applied in Supabase SQL Editor. Metadata checks found the new note-event column and both access policies. Rolled-back SQL probes exercised a note by a group owner who was not the assignee and an assignee handoff from Done to Open. A follow-up query found zero persisted verification notes. The dashboard Security Advisor showed zero errors and six existing warnings; those warnings were outside this change.
- Regression tests were red on the reported task behavior before the frontend fix. After the fix, 18 component/model tests, the production build, and four hosting-contract tests passed.
- Commit `dfaebad` was pushed to `main`. Vercel production deployment `dpl_9hoGs3Q7UTKzMxAmZNYb7tomsG75` reported Ready and served `https://tasktracker-workspace.vercel.app/`. The signed-in live page showed the partially complete two-assignee task in Active tasks and the fully complete task only in Task history. The note composer, assignee Reassign control, Members back button above the heading, directory role controls beside phone numbers, and Profile without role management were observed. Computed native option styles were dark text (`rgb(25, 25, 25)`) on white (`rgb(255, 255, 255)`); the operating-system dropdown popup itself was not captured. No production task or note was changed for this browser check.

## Role requests and member labels — 30 November 2026

- The user found that submitting a role request repeatedly replaced the same pending request, the Members directory showed access labels and account suffixes, notices persisted, and Reassign was hard to find.
- The seventh migration changed the role-request RPC to reject a second pending request and allow at most three new requests per member and group in a rolling seven-day period. It locks the membership row so concurrent submissions are checked in sequence. A rolled-back SQL probe confirmed both rejection cases, then a separate count found zero retained verification requests.
- Profile shows the pending request or weekly-limit message instead of a request form when applicable. Members directory rows show title, optional flat, and phone; the edit dialog still contains access controls and account email. The assignee status menu includes **Reassign…** as an action, opening the reassignment dialog without changing the status. Managers not assigned to a task also get a row-level Reassign action. Temporary application notices clear after five seconds.
- Four regression tests failed before the UI fix, then 22 component/model tests, the Vite production build, four hosting-contract tests, and `git diff --check` passed. Commit `873f1be` reached `main`; Vercel deployment `dpl_7M9hbu5R9B41FYGLJo1wRHnuMptK` reported Ready on `https://tasktracker-workspace.vercel.app/`. The signed-in live page exposed **Reassign…** in the status menu, opened its dialog, and showed `HEAD MEMBER` without `Task manager` or account codes in Members. The live browser check did not send a real role request or reassign a real task.

## Meeting schedules and task detail layout — 30 November 2026

- Moved group-visible freeform notes from Update history into a Notes list below photos in Evidence. Status and reassignment events remain in Update history. The row-level Reassign action now sits beside the status pill. Members show any provided flat/building location beside the title beneath the name; location input supports 80 characters.
- Added Meeting as a manager-created type with a required date and start/end time on one day. Times are stored as timestamps and displayed in each viewer's local time zone. Meetings use the existing assignee status workflow and move to Task history when all assignees are Done.
- The eighth SQL migration was applied to the dedicated Supabase project. Catalog checks found both meeting timestamp columns and the meeting RPC. An authenticated-owner SQL call created a meeting in a rolled-back transaction; a follow-up count found zero retained verification meetings. This did not send a real meeting invitation or notification.

- The frontend regression suite passed 24 tests, the Vite production build passed, four hosting-contract tests passed, and `git diff --check` was clean. Commit `5388762` was pushed to `main`. Vercel production deployment `dpl_E75D6TFLxUgqNeyjCUYQA5qgXvx5` reported Ready and assigned `https://tasktracker-workspace.vercel.app/`.
- On the signed-in live page, the selected task showed Leave a note and Notes within Evidence, and the row's Reassign action appeared beside Open. The New task form exposed Meeting date, Start time, and End time when Meeting was selected. The member edit form showed Flat / building location. The current live members have no flat/building location filled, so the populated directory display was verified by the component test rather than a production record. No live task, member, or meeting was changed during this browser check.

## Automate — Gmail pilot, 30 November 2026

- Added a database outbox and owner-controlled email settings with quiet hours; the Google Apps Script sender uses a token kept outside the repository. The initial 15-minute interval was reduced to 5 minutes after pilot feedback.
- Verified a self-test from the sender's Google account and a real assignment email for the live **Email pilot check** task in the sender's Gmail inbox. The private outbox showed one sent attempt and recorded the assignee's Done update. The task moved from the active list to Task history.
- Verified quiet-hour deferral with a second task: at 19:29 Asia/Kolkata and a temporary 19:00–08:00 quiet period, a sender run left the email pending with zero attempts. Restoring 20:00–08:00 and running again produced one sent outbox attempt and a received Gmail message. The assignee closed the task, and the normal quiet hours were confirmed in the database.
- Due-tomorrow and overdue sends still require observation in their real time windows. Invitations and role requests still use manual email drafts.

## Ship — installable phone app, 1 December 2026

- Added a web app manifest, branded 192/512-pixel and maskable icons, an Apple touch icon, and an Install Task Tracker section in Settings. The browser's install prompt is used when available; Android and iPhone menu instructions remain visible as fallback. No task data or API requests are cached, so shared tasks still require internet access.
- The install-prompt interaction test and all 24 existing frontend tests passed. The production build, four hosting-contract tests, and a manifest/icon size check passed. The local Settings dialog and the signed-in production Settings dialog both showed installation guidance; the production URL returned HTTP 200 for the page, manifest, and all manifest icons.
- A physical Android or iPhone installation and Google sign-in from the installed app have not yet been verified.

## Fresh building pilot preparation — 2 December 2026

- Added a manager-only **Add assignee** action to an existing task. It keeps the electrician's assignment while adding a plumber at Open; adding to completed work returns it to Active tasks. The old **Reassign** action still transfers one assignment. A task assignee can reopen their own Done status from Task history. A database trigger clears a prior complaint confirmation when a new assignment is inserted. The migration was applied manually in the dedicated project's SQL Editor.
- The focused interaction suite passed 20 tests; the full frontend suite passed 29 tests, the Slack server suite passed five, and the Vite production build passed. The signed-in production view showed the Add assignee button and member picker. This UI check did not insert a real new assignee.
- Checked the live layout at 390, 768, and 1440 CSS pixels. No horizontal document overflow was observed. A 12px mobile navigation override was corrected to 13px; the final production CSS computed at 13px on a 390px viewport, with no horizontal overflow. These are browser viewport checks, not physical phone or tablet tests.
- With explicit user confirmation, deleted the pilot's two Auth users, two groups, seven tasks and their dependent records, plus three uploaded images. The first SQL transaction hit a foreign-key constraint and rolled back; the ordered transaction succeeded. Post-reset counts were zero in all user-facing tables, the email outbox and both Storage buckets. The Gmail sender credential, trigger, schema and code remain. A fresh resident onboarding and notification test is still pending.
