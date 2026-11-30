/**
 * Task Tracker's no-domain email pilot. Run this from the Google account that
 * should appear as sender. Script Properties are configured in Apps Script,
 * never committed to Git or placed in the browser application.
 *
 * Required properties:
 *   SUPABASE_URL          https://PROJECT.supabase.co
 *   SUPABASE_ANON_KEY     Supabase publishable/anon key
 *   TASK_TRACKER_MAIL_TOKEN  Random secret stored in private.mail_pilot_auth
 */

function taskTrackerRpc_(name, payload) {
  const settings = PropertiesService.getScriptProperties();
  const base = settings.getProperty('SUPABASE_URL');
  const key = settings.getProperty('SUPABASE_ANON_KEY');
  if (!base || !key || !payload.p_token) throw new Error('Set all three Task Tracker script properties first.');
  const response = UrlFetchApp.fetch(base.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: key, Authorization: 'Bearer ' + key },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const code = response.getResponseCode();
  if (code < 200 || code >= 300) throw new Error(name + ' failed (HTTP ' + code + '): ' + response.getContentText());
  const body = response.getContentText();
  return body ? JSON.parse(body) : null;
}

function sendTaskTrackerEmails() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const token = PropertiesService.getScriptProperties().getProperty('TASK_TRACKER_MAIL_TOKEN');
    if (!token) throw new Error('Set TASK_TRACKER_MAIL_TOKEN in Script Properties.');
    const remaining = MailApp.getRemainingDailyQuota();
    if (remaining < 1) return;
    const jobs = taskTrackerRpc_('claim_pilot_emails', {
      p_token: token,
      p_limit: Math.min(remaining, 10),
    });
    for (const job of jobs) {
      let sent = false;
      try {
        MailApp.sendEmail({
          to: job.recipient,
          subject: job.subject,
          body: job.body,
          name: 'Task Tracker',
        });
        sent = true;
      } catch (error) {
        console.error('Could not send job ' + job.job_id + ': ' + error);
      }
      taskTrackerRpc_('finish_pilot_email', {
        p_token: token,
        p_job_id: job.job_id,
        p_sent: sent,
      });
    }
  } finally {
    lock.releaseLock();
  }
}

function installTaskTrackerTrigger() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === 'sendTaskTrackerEmails') ScriptApp.deleteTrigger(trigger);
  }
  ScriptApp.newTrigger('sendTaskTrackerEmails').timeBased().everyMinutes(15).create();
}

function sendPilotSelfTest() {
  const me = Session.getEffectiveUser().getEmail();
  if (!me) throw new Error('Google did not provide the sender address.');
  MailApp.sendEmail(me, 'Task Tracker email pilot check',
    'This self-test confirms that Task Tracker can send through your Google account. No group notifications were sent.');
}
