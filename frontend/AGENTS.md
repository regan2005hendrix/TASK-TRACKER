# Prototype Instructions

## Approved product direction

Use the universal task/complaint workflow for societies, clubs and small teams. The selected reference is the amber/lilac/cream mockup (`exec-287bcb45-82eb-43d1-97c1-a6037cb5198f.png`); retain the top-left product name and group selector, single task list, and direct row status dropdowns. The page heading is “Tasks and complaints”. Use the exact statuses Open, In progress, Blocked and Done.

The shared Supabase task workspace is now on `main` and live at `https://tasktracker-workspace.vercel.app/`. The signed-in flow passed an earlier two-account check on the feature preview, and the owner signed in on the live site on 30 November 2026. Preserve the 10 MB photo workflow, and verify group isolation with an unrelated signed-in account before claiming those specific checks passed. Consult the root README and docs/SHARED_BACKEND_SETUP.md for setup and verification status.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

User feedback on 28 November 2026: the original screenshot's text was too large. Default to Medium and offer Small/Medium/Large in Settings. Accept evidence images up to 10 MB while preserving browser-local storage limitations.

User feedback on 28 November 2026: keep Group settings and application Settings separate. Place a visible Settings gear next to the group selector on mobile. Use darker green for Done and darker red for Blocked status controls with legible white text.

User decision on 29 November 2026: people should sign in with Google, and a task update by one group member should become visible to other members. Keep task data in the shared database and isolate groups with row-level security.

User feedback on 29–30 November 2026: ordinary members submit complaints; owners or task managers create and assign tasks. Keep Profile as its own header action with Sign out and a compact Role requests section. Put member title and task-management access controls in the Members directory, not Profile or Settings. Do not show a “My role in…” section in Profile. Members request a title or task-management access through Profile; owners or task managers may approve titles, and only the owner may grant task-management access. Display duplicate names with group identity hints and never merge distinct Google accounts automatically. Keep unassigned tasks visible to group members but give status updates only to the assignee. Offer group creation through the group selector. In visible member and assignee labels, show full name with optional flat number and authorised phone number instead of email beside the name. Email delivery for invitations and role requests remains a separate integration until configured and verified; saved invitations must clearly explain how the owner sends the invite.

User feedback on 30 November 2026: move fully completed tasks out of the default list into a Task history view; a task with multiple assignees is complete only when every assignment is Done. Group members should be able to leave notes that every member can read. The current assignee and task managers may hand work to another member, resetting the assignment to Open while preserving history. Keep Reassign as a separate action with a member dropdown, not a fifth status. Make native status dropdown options legible. Put a button-like Back to tasks control above the Members heading and role editing beside each member's phone number in the Members directory.

Further feedback on 30 November 2026: an assignee should find Reassign in the status menu as an action, not as a saved status. In the Members directory, show the descriptive title and phone/flat identity hints without printing access labels such as Task manager or internal account suffixes. Keep access controls in each member's edit dialog. Only one role request may be pending per member and group, with at most three new requests per rolling seven days. Temporary application notices should disappear after five seconds.

Further feedback on 30 November 2026: show freeform task notes below photos in the Evidence section, separate from status Update history. In Members, show a provided flat/building location beside the title beneath the person's name. Put the row-level Reassign action beside the status control. Owners and task managers may schedule Meetings with a date, start time, end time, and selected members; keep the task status workflow for each assignee. Show meeting times in the viewer's local time zone. Email and WhatsApp automation are still future integrations until actually connected and tested.

User decision on 30 November 2026: use a no-domain Gmail sender for a small pilot; do not buy a domain. A Supabase email outbox and Google Apps Script sender code have been prepared, but email remains off until the owner enters the sender credential, approves Google's send-mail permission, installs the time trigger, and verifies real delivery. Quiet-hour controls belong in Group settings. Never claim that email works merely because the code or database objects exist. Keep invitations as manual drafts until automatic invitation delivery is separately implemented and verified.

User decision on 1 December 2026: make the live website installable on a phone as an app. Keep installation guidance in application Settings, retain the same online task workspace, and verify that existing flows still work. Do not imply offline task editing or push notifications are present.
