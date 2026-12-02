import { createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const actionWords = /\b(update|upload|replace|change|fix|correct|add|remove|review|check|prepare|write|create|make|send|share|revise|edit|complete|give|list|draft|summarize|take a look|not looking (?:proper|right|good)|looks? wrong|is wrong|doesn.t look right)\b/i;
const greetings = /^(?:hi|hello|hey|good (?:morning|afternoon|evening)|thanks?|ok(?:ay)?|test|ping)[!.,\s]*$/i;

export function verifySlackRequest(rawBody, timestamp, signature, secret, now = Date.now()) {
  if (!secret || !/^\d+$/.test(String(timestamp)) || Math.abs(now - Number(timestamp) * 1000) > 300000) return false;
  if (!/^v0=[0-9a-f]{64}$/.test(String(signature))) return false;
  const expected = `v0=${createHmac('sha256', secret).update(`v0:${timestamp}:${rawBody}`).digest('hex')}`;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export function taskCandidate(text, targetSlackId, context = []) {
  const mention = `<@${targetSlackId}>`;
  if (!text?.includes(mention)) return null;
  const request = text.replaceAll(mention, '').replace(/<https?:\/\/[^|>]+\|([^>]+)>/g, '$1').trim();
  if (!request || greetings.test(request) || !actionWords.test(request)) return null;
  // Praise and open-ended questions are not assignments, even when they mention an action word.
  if (/\b(?:looks?|looking) (?:good|great|fine|perfect)\b/i.test(request)
    && !/\b(?:please|can you|could you|need to|should|must|fix|change|update|review)\b/i.test(request)) return null;
  if (/^(?:does|do|is|are|was|were)\b/i.test(request) && /\?$/.test(request)
    && !/\b(?:fix|change|update|review|check)\b/i.test(request)) return null;
  const qualityIssue = /not looking (?:proper|right|good)|looks? wrong|is wrong|doesn.t look right/i.test(request);
  if (qualityIssue && !context.some(message => message.text && message.text !== text)) return null;
  const title = qualityIssue && request.length < 35 ? 'Review the issue flagged in Slack' : request.split(/[\n.!?]/)[0].trim().slice(0, 120);
  return { title: title || 'Review request from Slack', request };
}

export function contextMessages(messages, event, windowSeconds = 20 * 60) {
  const windowStart = Number(event.ts) - windowSeconds;
  return messages.filter(message => Number(message.ts) <= Number(event.ts)
    && Number(message.ts) >= windowStart && !message.bot_id && !message.subtype
    && message.text?.trim() && !greetings.test(message.text.trim()))
    .sort((a, b) => Number(a.ts) - Number(b.ts)).slice(-5);
}

export function slackPermalink(channel, ts) {
  return `https://app.slack.com/archives/${channel}/p${ts.replace('.', '')}`;
}

export function adminClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase server configuration is missing');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function requiredSlackConfig() {
  const values = {
    team: process.env.SLACK_TEAM_ID,
    channel: process.env.SLACK_CHANNEL_ID,
    target: process.env.SLACK_TARGET_USER_ID,
    group: process.env.SLACK_GROUP_ID,
    assignee: process.env.SLACK_ASSIGNEE_USER_ID,
    token: process.env.SLACK_BOT_TOKEN,
    signingSecret: process.env.SLACK_SIGNING_SECRET,
  };
  if (Object.values(values).some(value => !value)) throw new Error('Slack pilot configuration is incomplete');
  return values;
}

export async function slackApi(method, parameters, token) {
  const form = method.startsWith('conversations.');
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json; charset=utf-8' },
    body: form ? new URLSearchParams(parameters).toString() : JSON.stringify(parameters),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(`Slack ${method} failed: ${result.error || response.status}`);
  return result;
}

export function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

export async function rawRequestBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}
