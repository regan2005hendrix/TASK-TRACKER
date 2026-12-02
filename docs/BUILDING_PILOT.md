# Building pilot walkthrough

Use one group for the building. The owner should invite only people authorized to participate. Membership is controlled by saved invitations for exact Google email addresses; the app cannot independently prove that an invitee lives in the building. Membership removal is not yet exposed in the website; arrange an administrator database update if someone must lose access during the pilot.

## Before inviting residents

1. In Google Cloud, add each pilot Google account to the OAuth **Test users** list while the app is in Testing. A saved Task Tracker invitation alone does not let that person sign in.
2. In Task Tracker **Group settings**, check the group name, quiet hours, and time zone. Email is off for a new group. Turn it on only after the Gmail pilot sender is running and the group owner accepts the personal-Gmail sender and quota limits.
3. Pick a small pilot: an owner, a secretary or head member with task-management access, and two or three residents using real phones. Invite those accounts in **Members**. Open and send each pending invitation email draft; the app only saves the invitation and opens a draft.
4. The earlier Task Tracker pilot users and groups were cleared on 2 December 2026. On any device that was already signed in, use **Profile → Sign out**, then **Continue with Google** before creating the new building group. The old browser session can remain cached briefly after its database user is deleted.

## One-resident phone test

1. The resident opens the invitation on their phone, visits the live site, and signs in with the **same Google account** that was invited. If Google blocks access, confirm that account is on the OAuth Test users list.
2. The resident taps **Join group**. Check that the correct group appears in the group selector, that another resident's private task is absent, and that **New complaint** is available.
3. The owner or secretary assigns a small test task to that resident. Confirm it appears on the resident's already-open phone view and after a reload. Confirm that an unassigned resident cannot see it. The owner and secretary should still see it. Add a second assignee to the same task, check that both can see their own status, and verify that Reassign still transfers one assignment when needed.
4. If this group has email enabled, check that the recipient receives the assignment email after the five-minute sender run, subject to quiet hours. Check the title and app link. A status update or note should stop further reminder jobs for that assignment. Do not treat a queued message as proof of delivery.
5. Schedule a short meeting for the resident. Confirm the date and local start/end times on the resident's phone. Someone not invited to the meeting should not see it.
6. Have the resident submit a test complaint. The owner marks the assigned repair Done. The complaint should remain in the active list with **Waiting for reporter**. The resident chooses **Still not fixed** with a reason; the assignment returns to Open and the reason appears in Update history. After a second Done, the resident chooses **Confirm fixed** and the complaint moves to Task history.

Record the phone model/browser, invited account, group, actual email delivery time, meeting time shown, and any failure. Use synthetic task titles and photos for the test. Remove synthetic test records only through a separately reviewed cleanup; keep real resident history intact.

## Limits before a wider rollout

Google OAuth is currently in Testing, so every pilot account needs external test-user setup. Invitations and role requests use manual email drafts. Email reminders use a personal Gmail Apps Script sender with a small daily quota; they are unsuitable for a full-building broadcast. WhatsApp, push notifications and offline task editing are not connected. Move OAuth to an appropriate production configuration and choose a scaled notification sender before onboarding all residents.
