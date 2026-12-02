import { adminClient, check, contextMessages, rawRequestBody, requiredSlackConfig, slackApi, slackPermalink, taskCandidate, verifySlackRequest } from '../../server/slack.js';

export const config = { api: { bodyParser: false } };

async function importMessage(envelope, settings) {
  const event = envelope.event;
  if (event?.type !== 'message' || event.subtype || event.bot_id || event.channel !== settings.channel
    || envelope.team_id !== settings.team || event.user === undefined) return;
  if (!event.text?.includes(`<@${settings.target}>`)) return;
  const db = adminClient();
  const { data: existingEvent } = await db.from('slack_import_events').select('slack_event_id').eq('slack_event_id', envelope.event_id).maybeSingle();
  if (existingEvent) return;

  const threadTs = event.thread_ts || event.ts;
  const query = event.thread_ts
    ? { channel: settings.channel, ts: threadTs, limit: 20 }
    : { channel: settings.channel, latest: event.ts, inclusive: true, limit: 10 };
  const history = await slackApi(event.thread_ts ? 'conversations.replies' : 'conversations.history', query, settings.token);
  const context = contextMessages(history.messages || [], event, event.thread_ts ? 7 * 24 * 60 * 60 : 20 * 60)
    .filter(message => event.thread_ts || message.user === event.user || message.ts === event.ts);
  const candidate = taskCandidate(event.text, settings.target, context);
  if (!candidate) return;
  const lines = context.map(message => `• ${message.user || 'Member'}: ${message.text.replace(/\s+/g, ' ').slice(0, 1000)}`);
  if (!context.some(message => message.ts === event.ts)) lines.push(`• ${event.user}: ${event.text.slice(0, 1000)}`);
  const details = `Imported from Slack. Original request: ${slackPermalink(settings.channel, event.ts)}\n\n${lines.join('\n')}\n\nCheck the request and adjust the deadline if needed.`.slice(0, 6000);

  check(await db.from('slack_import_events').insert({ slack_event_id: envelope.event_id }));
  let newTaskId;
  try {
    const link = check(await db.from('slack_task_links').select('task_id,last_source_ts')
      .eq('slack_team_id', settings.team).eq('slack_channel_id', settings.channel)
      .eq('slack_thread_ts', threadTs).eq('slack_target_user_id', settings.target).maybeSingle());
    if (link) {
      if (Number(event.ts) > Number(link.last_source_ts)) {
        check(await db.from('tasks').update({ details }).eq('id', link.task_id));
        check(await db.from('slack_task_links').update({ last_source_ts: event.ts, slack_source_ts: event.ts })
          .eq('task_id', link.task_id));
      }
      check(await db.from('slack_import_events').update({ task_id: link.task_id }).eq('slack_event_id', envelope.event_id));
      return;
    }
    const group = check(await db.from('groups').select('id,owner_id').eq('id', settings.group).single());
    check(await db.from('group_members').select('user_id').eq('group_id', settings.group)
      .eq('user_id', settings.assignee).single());
    const deadline = new Date();
    deadline.setUTCDate(deadline.getUTCDate() + 7);
    const task = check(await db.from('tasks').insert({ group_id: settings.group, title: candidate.title,
      details, kind: 'Task', creator_id: group.owner_id, deadline: deadline.toISOString().slice(0, 10) })
      .select('id').single());
    newTaskId = task.id;
    check(await db.from('task_assignments').insert({ task_id: task.id, group_id: settings.group, assignee_id: settings.assignee }));
    check(await db.from('slack_task_links').insert({ task_id: task.id, slack_team_id: settings.team,
      slack_channel_id: settings.channel, slack_thread_ts: threadTs, slack_source_ts: event.ts,
      slack_source_user_id: event.user, slack_target_user_id: settings.target, last_source_ts: event.ts }));
    check(await db.from('slack_import_events').update({ task_id: task.id }).eq('slack_event_id', envelope.event_id));
  } catch (error) {
    if (newTaskId) await db.from('tasks').delete().eq('id', newTaskId);
    await db.from('slack_import_events').delete().eq('slack_event_id', envelope.event_id);
    throw error;
  }
}

export default async function handler(request, response) {
  if (request.method !== 'POST') return response.status(405).end();
  const signingSecret = process.env.SLACK_SIGNING_SECRET;
  if (!signingSecret) return response.status(503).json({ error: 'Slack pilot is not configured' });
  const raw = await rawRequestBody(request);
  if (!verifySlackRequest(raw, request.headers['x-slack-request-timestamp'],
    request.headers['x-slack-signature'], signingSecret)) return response.status(401).end();
  let envelope;
  try { envelope = JSON.parse(raw); }
  catch { return response.status(400).end(); }
  if (envelope.type === 'url_verification') return response.status(200).send(envelope.challenge);
  if (envelope.type !== 'event_callback') return response.status(200).end();
  let settings;
  try { settings = requiredSlackConfig(); }
  catch { return response.status(503).json({ error: 'Slack pilot is not configured' }); }
  try { await importMessage(envelope, settings); return response.status(200).end(); }
  catch (error) { console.error('Slack import failed', error.message); return response.status(500).end(); }
}
