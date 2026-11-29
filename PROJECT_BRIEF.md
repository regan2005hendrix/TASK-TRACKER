# Task tracker — working project brief

Status: interactive browser-local frontend implemented on 28 November 2026 after user design selection. See README.md for current scope and design-qa.md for the blocked visual verification. Accounts, shared backend, deployment and notification delivery remain unimplemented. The production stack, pilot and reminder policy below remain proposals; this frontend milestone uses React/Vite from the design starter.

## Problem hypothesis

For a secretary or small-team coordinator, assignments become scattered across conversations. Assignees forget deadlines, updates are hard to find, and the coordinator spends time chasing people. A shared task record with clear ownership, history, and restrained reminders may reduce that work.

Validate this with recent examples before implementation. Existing task tools may already solve it; investigate what prevents the pilot group from using them.

## Pilot proposal

User confirmed on 2026-11-28 that no pilot group is currently recruited. The task-tracker idea came from the contest discussion; personal experience of this problem has not yet been established.

- One existing society committee, ideally one secretary and 3–5 members.
- If that group cannot participate, use one accessible club or small team with the same coordination pattern.
- Recruit people who have real tasks during this project and can use the chosen notification channel.
- Run a 5–7 day pilot with approximately 10–15 ordinary, low-stakes tasks.
- Pilot group and availability are not confirmed.

Ask the coordinator and at least two assignees:

1. What was the last assignment that was forgotten or required repeated chasing?
2. Where was it recorded, and was its owner and deadline explicit?
3. How many follow-ups were needed? How long did they take?
4. What do you use now, and why has it not solved this?
5. Would you open a task link and record a short update? Do you check email?
6. What reminder frequency and quiet hours would feel acceptable?

Record anonymized examples and a baseline: manual follow-ups per task, tasks updated before a chase, and missed deadlines. Proposed pilot success: at least 4 participants use the app, at least 10 real tasks are tracked, and the coordinator reports fewer manual follow-ups with supporting counts. A small pilot provides directional evidence, not proof of broad effectiveness.

## Proposed first release

- One private group, with pre-enrolled members; no public signup or organization management.
- Two roles: secretary/coordinator and member.
- Coordinator creates and edits title, details, one assignee, and deadline.
- Group members can view group tasks; only the assigned member and coordinator can record task status updates. Validate this visibility choice with the pilot.
- Statuses: Open, In progress, Blocked, Done.
- Clear separation between creator/coordinator and responsible assignee.
- A task detail view with an append-only history: actor, timestamp, status changes, short progress notes, and relevant assignment/deadline edits.
- List filters: Mine, status, assignee, due soon, overdue; search by title if time permits.
- One prominent New task action for the coordinator.
- Email reminders with configurable timing, quiet hours, and visible reminder state.
- Responsive mobile and desktop screens, accessible forms, and useful loading, empty, success, and error states.

No payments, AI, WhatsApp integration, attachments, subtasks, recurring tasks, chat, complex analytics, or multiple notification channels in this release.

## Reminder policy to settle before implementation

Proposed literal interpretation of the brief:

- A task has reminders enabled or disabled, an upcoming lead time, and an overdue repeat interval.
- Start with a small set of timing presets rather than a scheduling builder.
- Example defaults to validate: upcoming reminder 24 hours before deadline; overdue at most once per day; quiet hours 20:00–08:00 Asia/Kolkata.
- An explicit assignee status update or progress note stops the current reminder cycle. Opening the task or reading email is not an update.
- Done disables reminders. An unfinished task whose reminders stopped remains visibly unfinished or overdue.
- Proposed restart rule: the coordinator must explicitly resume reminders, with the action recorded in history. Do not silently resume after an arbitrary delay.
- Reassignment, reopening, and deadline edits must have explicit, tested restart behavior.
- Quiet-hour reminders are deferred to the next allowed time; recheck eligibility before dispatch.
- Store timestamps in UTC and apply the group's named timezone when displaying dates and evaluating quiet hours.
- Send from a server-side scheduled worker while browsers are closed. Re-read task state before sending, deduplicate reminders, and use bounded retries and an auditable delivery log.
- Email delivery is external: distinguish queued, provider accepted, delivered when confirmed, and failed. Do not equate provider acceptance with inbox delivery.
- All changes happen in the app; emails link to its task detail view.

The stop/restart interpretation still requires user confirmation because it affects whether an unfinished task receives later reminders.

## Proposed stack

| Area | Choice | Purpose |
| --- | --- | --- |
| Application | Next.js App Router + TypeScript | UI and server-side mutations in one repository |
| UI | Tailwind CSS, selected accessible components | Minimal consistent forms, dialogs, filters, and responsive layouts |
| Data and identity | Supabase Postgres + Auth | Persist members, tasks, history, and reminder settings |
| Authorization | Server-side checks + Postgres row-level security | Enforce group membership and role permissions |
| Background reminders | Supabase Cron invoking a protected Edge Function | Evaluate reminders without requiring an open browser |
| Email | Resend, subject to pilot fit | One external notification channel |
| Hosting | Vercel | Deploy the web application |
| Verification | Vitest + Playwright + database permission checks | Reminder rules, role boundaries, and actual user journeys |
| Repository | GitHub with CI | Version history, repeatable checks, and submission |

Proposed minimum data model: group settings, memberships, tasks, task events, and reminder delivery records. Task status and history must be written atomically. Keep privileged notification credentials on the server. No separate Express API or always-running Node server is needed for this scope.

## External setup and early risks

- GitHub repository, Vercel project, and an isolated Supabase project for this tracker.
- A Resend account, API key, and access to a sender domain's DNS for verification before real pilot mail. Never reuse unrelated production secrets.
- Pre-enrolled pilot accounts and a tested sign-in method. If login uses email, configure and verify its email delivery too.
- Validate current provider quotas and potential costs before choosing plans; no promise that the whole setup is free.
- Configure the scheduler and protected worker; store secrets securely.
- Send an end-to-end test to a participating recipient early. A simulated email log is useful during development but does not verify notification delivery.
- If email is unsuitable or sender verification is unavailable, revisit the channel decision before relying on it for the pilot.

## Eight-stage delivery plan — confirmed contest stages

Confirmed from the submission form linked by the official access-code page: Understand, Plan, Build, Test, Review, Document, Ship, Automate.

Contest check updated 2026-11-28: the access-code page and its linked submission form confirm the assignment and rules. Deadline is one month from the participant's workshop date; the user's date is still needed. The 15–21 days remain our proposed delivery budget. Build individually and start within the challenge window. The project must be new and publicly accessible, without confidential employer code, customer data, or credentials. Keep pilot identities and private task data out of the public submission.

Official challenge page: https://www.geeksforgeeks.org/build-with-codex-access-code

Linked submission form: https://docs.google.com/forms/d/e/1FAIpQLScmhNGybHj5MBDIqfYy_u_bZWBR7xec9_VbiInaSVbRYESVjg/viewform

| Stage | Target days | Evidence / exit condition |
| --- | --- | --- |
| Understand | 1–2 | Recent examples, accessible pilot, current workflow and baseline |
| Plan | 3–4 | Scope, roles, reminder rules, wireframes, schema, permissions, acceptance criteria |
| Build | 5–9 | Working create → assign → update → history journey; notification delivery experiment early |
| Test | 10–11 | Permission checks, scheduler and quiet-hour cases, responsive browser checks, received pilot email |
| Review | 12 | Recorded code/UX review, findings, fixes, and relevant verification |
| Document | 13 | Reproducible README, architecture/decisions, evidence pack, screenshots and demo outline |
| Ship | 14 | Hosted app or runnable release, clean setup verification, deployment smoke checks |
| Automate | 15–21 | Verify unattended reminders, CI and job failure visibility; complete pilot and demo |

Stages overlap. Design belongs in Plan; pilot evaluation spans Test through Automate. Start the 5–7 day pilot as soon as a safe usable preview is available, ideally by day 10. Build the scheduler during Build and test it before the pilot; Automate is final operational verification, not the first implementation of reminders. Finish within 15 days if necessary and use remaining days for pilot fixes and submission preparation.

## Contest rubric and evidence

| Criterion | Points |
| --- | --- |
| Lifecycle Coverage and Depth | 30 |
| Codex Capability Use and Fit | 25 |
| Model and Reasoning-Effort Discipline | 20 |
| Working Result and Engineering Craft | 15 |
| Problem Worth Solving and Originality | 10 |

Submission requires a public GitHub repository with source, genuine commit history, AGENTS.md, and tests; a Codex Evidence Pack link; and a live URL or runnable release with setup instructions. Do not manufacture earlier commits or claim unperformed stages.

Maintain evidence from the beginning: stage, task/problem, actual Codex capability used, actual model and reasoning setting when known, why that choice fits, resulting artifact/commit, verification, and limitations. Mark unknown runtime details as unknown. Use capabilities only where useful; do not inflate usage to fill a checklist. The rubric rewards model/effort discipline, so distinguish small routine work from deeper architecture, permission, reminder, and review work. No AI product feature is required by the checked text.

## Verification and submission

Demonstrate two different accounts: coordinator creates a task; assignee sees it and updates status; coordinator sees persistent history. Verify unauthorized edits are rejected, including direct requests. Test upcoming/overdue eligibility, update and Done suppression, quiet hours crossing midnight, timezone boundaries, duplicate scheduler runs, retries, and rescheduling.

The final submission should include a README with the problem, pilot evidence, stack, setup, environment variable names without secrets, migrations, test commands/results, notification setup, limitations, and deployed link. Include screenshots using fictional or anonymized data and a 2–3 minute demo. Label simulated notification examples clearly and separately from verified real sends.

## Local inspection — 2026-11-28

Workspace was empty at inspection, with no existing source, package manifest, Git metadata, or local agent instructions found. Available commands: Node.js v26.13.0, npm 11.20.0, Git 2.56.0.windows.4, Python 3.12.10. No dependencies installed and no application checks run.

## References checked during planning

- Next.js installation: https://nextjs.org/docs/app/getting-started/installation
- Supabase Cron: https://supabase.com/docs/guides/cron
- Supabase change log: https://supabase.com/changelog.md
- Resend verified domains: https://resend.com/docs/dashboard/domains/introduction

## Available skills to apply when their stage begins

- Supabase: database, authentication, permissions, and reminder scheduling.
- Vercel backend, deployment, and environment skills: application hosting and configuration.
- Product Design: screen exploration, implementation from a selected design, and screenshot-based UX checks when requested.
- Diagnosing Bugs: reproduce and resolve actual failures.
- Code review: review completed changes before release.
- Browser/computer-use tools: verify desktop and mobile flows and capture submission screenshots.

Skills assist development; they are not application features or evidence that the app already works. Keep work as a solo project unless the contest's rules explicitly permit other contributors.
