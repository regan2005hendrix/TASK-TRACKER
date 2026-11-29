# Member directory, permissions, and group tasks — draft plan

Status: historical plan, now partly implemented. On 29 November 2026 the shared preview gained free-text role labels, owner-granted task-management access, a member directory, multi-assignee tasks, assignee-only status changes, private shared evidence, and member-submitted complaints. Email reminders and the remaining live checks are still pending. The proposal and open questions below record the original design thinking.

## Goal

Make the universal Task Tracker useful for a society with about 100 flats while keeping it suitable for clubs and small teams. A coordinator should find the right person quickly, assign a task to one or many members, and see each person's response. Members should update only their own assignments.

## 1. Member identity and directory

The signed-in account ID identifies a person internally. Full name, flat label, phone, email, and photo help humans recognise them; none of those fields alone is a unique person ID. Flat label is optional and belongs to a group, so it does not appear as a required field in club or small-team groups.

Proposed directory header: `100 active members · 4 invitations pending`. Search should match partial first name, surname, flat label, and email without requiring an exact name. Rows show a small photo or initials, full name, flat label, and role label. An expanded member view shows email and phone to authorised people. On mobile, use readable cards instead of a cramped table.

Example search for `Regan`:

| Full name | Flat | Email shown when choosing a person |
| --- | --- | --- |
| Regan D'Souza | A-104 | regan.dsouza@example.com |
| Regan Shah | A-104 | regan.shah@example.com |
| Regan D'Souza | A-106 | regan.106@example.com |

The first two share a flat; the first and third share a full name. The picker shows all three details. If full name and flat also match, email distinguishes the accounts. If contact information is missing, show an explicit `Email not available` state rather than guessing. The account ID remains the underlying identity.

The member can edit their display name, optional phone number, and profile picture. The owner or authorised manager can set and correct a group-specific flat label and free-text role label. Email comes from Google sign-in and is shown as an account address, not an owner-editable identity field. A Google photo can be offered as an initial avatar; the member can upload a replacement. Images need file-type and size limits, a fallback to initials, and access rules for the storage bucket. A profile photo is separate from task evidence.

**Privacy default:** owners and authorised task managers may view directory contact details needed for coordination. Ordinary members see their own phone/email and only the identification details needed for tasks they can view. Phone numbers do not appear in public pages or repository screenshots. Enforce this in the database by separating private contact fields from broadly readable member identity fields; merely hiding fields in the interface would still expose them through the API. Confirm this visibility policy before implementation.

## 2. Typed titles and actual permissions

The invitation or member editor has a text field `Role or title`, e.g. Secretary, Electrician, Resident, Volunteer. There is no fixed job-title dropdown. Titles are display data and never grant access. The group owner separately grants `Can create and assign tasks` to a trusted member. Only the owner grants or removes that permission. Show an Owner badge based on actual ownership, independent of any typed title.

| Action | Group owner | Task manager | Ordinary member |
| --- | --- | --- | --- |
| View group task list | Yes | Yes | Yes, subject to final visibility decision |
| Invite or remove members; grant permissions | Yes | No | No |
| Edit group name and type | Yes | No | No |
| Create and assign tasks | Yes | Yes | No |
| Reassign an unavailable assignee | Yes | Yes; recorded in history | No |
| Change assignment status or add progress | Only if assigned | Only if assigned | Only if assigned |

The owner can inspect a task and ask for an update without marking somebody else's work Done. Comments from owners/managers should be displayed as comments, distinct from an assignee's progress update. The database must enforce these permissions; hiding a button is insufficient. Existing creator-or-assignee status permission will be narrowed to assignee only.

## 3. Group onboarding and searchable selection

The owner first builds a group roster by inviting Google-account email addresses. For about 100 people, add a bulk invitation form where the owner can paste several emails, review invalid/duplicate entries, and save them together. An invitation is still pending until the recipient signs in and joins. Current invitations do not send email; notification delivery is a separate milestone.

When creating a task, the picker searches only active members of the current group. It shows a checkbox per result and keeps previous selections when the search text changes. The collapsed field displays a count and a few selected names, not 100 chips. The open picker offers:

- `Select all 12 matching` when search filters the roster.
- `Select all 100 members` as a separate action for the entire group.
- `Clear all selections`, including members hidden by the current search.

The owner reviews the final count before creating a task. Search and selection must work by keyboard and touch as well as mouse. For a roster of roughly 100, begin with client-side filtering of the already-authorised member list and measure before adding a search service.

## 4. One task, individual assignments

One task can have one or many assignments. For `Sunday society meeting`, 100 selected members produce 100 separate assignments under one task. Each member sees and changes only their own Open / In progress / Blocked / Done status. The task list shows a single row with aggregate progress such as `68 of 100 Done`; details list members, their current status, and history. One member marking Done does not complete anyone else's assignment.

A meeting may instead need Going / Can't attend / No response. That is an attendance response, not task progress. Keep the first implementation focused on task assignments and settle the attendance decision before building a meeting-specific control.

Reassignment must retain a record of the previous assignee, new assignee, actor, and time. Reminder eligibility and quiet hours belong to each assignment, so a member who updates stops only their own reminder cycle. Email links open the app's assignment view; a notification alone does not change status. WhatsApp replies would require a later official Business Platform integration and verified account mapping.

## 5. Proposed implementation sequence

1. **Permissions:** make status and progress updates assignee-only in UI and database; allow only owner/task managers to create tasks. Verify denied direct API requests.
2. **Roster:** add optional flat label, phone, role label, and member-controlled photo; build searchable directory, contact visibility, and bulk invite review.
3. **Picker:** build accessible search, multi-selection, select-all-matching, select-all-group, clear-all, and count preview. Test duplicate names and shared flats.
4. **Assignments:** migrate existing single-assignee tasks into per-member assignments without losing status or history; add grouped list and member detail views.
5. **Reminders:** send one-channel email reminders per assignment with quiet hours and update suppression after external sender setup is complete.

Each stage needs a reversible database migration, browser verification with at least two real accounts, and permission tests using owner, manager, assignee, unrelated member, and non-member identities. Shared profile photos require a private storage bucket with access policies. Supabase documents [RLS for database access](https://supabase.com/docs/guides/database/postgres/row-level-security) and [Storage access control](https://supabase.com/docs/guides/storage/security/access-control). The member picker should follow [W3C multi-select keyboard guidance](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/).

## Decisions to confirm before implementation

- [ ] Should every group member see every task, or only the owner, task managers, creator, and assignees? The current app shows group tasks to all group members.
- [ ] Should phone and email be visible only to the owner and task managers? Recommended: yes; ordinary members see their own details.
- [ ] Should a meeting use task statuses or a separate attendance response? Recommended: separate attendance response in a later milestone.
- [ ] Can task managers edit flat labels and role labels, or only the owner? Recommended: owner and task managers, with changes recorded.
- [ ] Should bulk invitations send actual email at launch? Current app only stores invitation records; delivery requires the email integration.

## Implementation note

This plan itself made no product changes. Later commits added the migrations, interface, storage buckets and access policies described above. No real resident contact data should be added to demo fixtures or public screenshots.
