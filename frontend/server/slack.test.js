import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import eventsHandler from '../api/slack/events.js';
import { contextMessages, slackApi, taskCandidate, verifySlackRequest } from './slack.js';

test('only a tagged actionable request becomes a task', () => {
  assert.equal(taskCandidate('hi <@U123>', 'U123'), null);
  assert.equal(taskCandidate('<@U123> hello!', 'U123'), null);
  assert.equal(taskCandidate('<@U123> please', 'U123'), null);
  assert.equal(taskCandidate('<@U999> update images', 'U123'), null);
  assert.equal(taskCandidate('<@U123> the website looks good', 'U123'), null);
  assert.equal(taskCandidate('<@U123> does this look good?', 'U123'), null);
  assert.equal(taskCandidate('<@U123> please check if the website looks good', 'U123').title, 'please check if the website looks good');
  assert.equal(taskCandidate('<@U123> please update the images', 'U123').title, 'please update the images');
  assert.equal(taskCandidate('<@U123> give me 5 points', 'U123').title, 'give me 5 points');
  assert.equal(taskCandidate('<@U123> this is not looking proper', 'U123'), null);
  assert.equal(taskCandidate('<@U123> this is not looking proper', 'U123', [
    { text: 'Here is the new homepage preview' },
  ]).title, 'Review the issue flagged in Slack');
});

test('nearby relevant messages stay in chronological context', () => {
  const event = { ts: '3000.000002' };
  const result = contextMessages([
    { ts: '3000.000002', text: '<@U123> fix the image', user: 'U9' },
    { ts: '2999.000001', text: 'hello', user: 'U9' },
    { ts: '2998.000001', text: 'Use the new logo', user: 'U9' },
    { ts: '1.000001', text: 'old request', user: 'U9' },
  ], event);
  assert.deepEqual(result.map(item => item.text), ['Use the new logo', '<@U123> fix the image']);
});

test('Slack signatures require the raw body and a recent timestamp', () => {
  const body = '{"type":"url_verification","challenge":"abc"}';
  const timestamp = '1000000';
  const signature = `v0=${createHmac('sha256', 'secret').update(`v0:${timestamp}:${body}`).digest('hex')}`;
  assert.equal(verifySlackRequest(body, timestamp, signature, 'secret', 1000000000), true);
  assert.equal(verifySlackRequest(body + ' ', timestamp, signature, 'secret', 1000000000), false);
  assert.equal(verifySlackRequest(body, timestamp, signature, 'secret', 1000500000), false);
});

test('Slack can verify the event URL before a bot token is issued', async () => {
  const oldSecret = process.env.SLACK_SIGNING_SECRET;
  process.env.SLACK_SIGNING_SECRET = 'test-signing-secret';
  const body = JSON.stringify({ type: 'url_verification', challenge: 'challenge-123' });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const request = Readable.from([body]);
  request.method = 'POST';
  request.headers = {
    'x-slack-request-timestamp': timestamp,
    'x-slack-signature': `v0=${createHmac('sha256', process.env.SLACK_SIGNING_SECRET)
      .update(`v0:${timestamp}:${body}`).digest('hex')}`,
  };
  const response = { statusCode: 200, status(code) { this.statusCode = code; return this; },
    send(value) { this.body = value; return this; }, end() { return this; } };
  try {
    await eventsHandler(request, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body, 'challenge-123');
  } finally {
    if (oldSecret === undefined) delete process.env.SLACK_SIGNING_SECRET;
    else process.env.SLACK_SIGNING_SECRET = oldSecret;
  }
});

test('thread history uses Slack form encoding', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => {
      assert.equal(options.headers['Content-Type'], 'application/x-www-form-urlencoded');
      assert.equal(new URLSearchParams(options.body).get('ts'), '123.456');
      return { ok: true, json: async () => ({ ok: true, messages: [] }) };
    };
    await slackApi('conversations.replies', { channel: 'C123', ts: '123.456' }, 'bot-token');
  } finally { globalThis.fetch = originalFetch; }
});
