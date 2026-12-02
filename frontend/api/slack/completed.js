import { adminClient, check, requiredSlackConfig, slackApi } from '../../server/slack.js';

export default async function handler(request, response) {
  if (request.method !== 'POST') return response.status(405).end();
  let settings;
  try { settings = requiredSlackConfig(); }
  catch { return response.status(503).json({ error: 'Slack pilot is not configured' }); }
  const token = /^Bearer (.+)$/.exec(request.headers.authorization || '')?.[1];
  if (!token) return response.status(401).end();
  const db = adminClient();
  const { data: identity, error: authError } = await db.auth.getUser(token);
  if (authError || !identity.user) return response.status(401).end();
  const assignmentId = request.body?.assignmentId;
  if (typeof assignmentId !== 'string' || !/^[0-9a-f-]{36}$/i.test(assignmentId)) return response.status(400).end();

  try {
    const assignment = check(await db.from('task_assignments')
      .select('id,task_id,group_id,assignee_id,status').eq('id', assignmentId).maybeSingle());
    if (!assignment || assignment.assignee_id !== identity.user.id) return response.status(403).end();
    if (assignment.group_id !== settings.group || assignment.status !== 'Done') return response.status(204).end();
    const allAssignments = check(await db.from('task_assignments').select('status').eq('task_id', assignment.task_id));
    if (!allAssignments.length || allAssignments.some(item => item.status !== 'Done')) return response.status(204).end();
    const link = check(await db.from('slack_task_links').select('*').eq('task_id', assignment.task_id).maybeSingle());
    if (!link || link.completion_message_ts || link.slack_channel_id !== settings.channel
      || link.slack_team_id !== settings.team) return response.status(204).end();
    const stale = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const claimed = check(await db.from('slack_task_links').update({ completion_claimed_at: new Date().toISOString() })
      .eq('task_id', assignment.task_id).is('completion_message_ts', null)
      .or(`completion_claimed_at.is.null,completion_claimed_at.lt.${stale}`).select('task_id').maybeSingle());
    if (!claimed) return response.status(204).end();

    try {
      const task = check(await db.from('tasks').select('title').eq('id', assignment.task_id).single());
      const result = await slackApi('chat.postMessage', {
        channel: link.slack_channel_id,
        thread_ts: link.slack_thread_ts,
        text: `<@${link.slack_source_user_id}> The assigned task *${task.title.replace(/[<>*]/g, '')}* was marked Done in Task Tracker.`,
        unfurl_links: false,
      }, settings.token);
      check(await db.from('slack_task_links').update({ completion_message_ts: result.ts })
        .eq('task_id', assignment.task_id));
      return response.status(200).json({ sent: true });
    } catch (error) {
      await db.from('slack_task_links').update({ completion_claimed_at: null }).eq('task_id', assignment.task_id);
      throw error;
    }
  } catch (error) {
    console.error('Slack completion notification failed', error.message);
    return response.status(502).json({ error: 'Task saved, but Slack notification failed' });
  }
}
