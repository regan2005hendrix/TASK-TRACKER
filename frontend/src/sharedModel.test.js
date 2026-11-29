import { expect, it } from 'vitest';
import { assignmentSummary, memberIdentity, parseInviteEmails, searchMembers } from './sharedModel';

it('finds people with the same first name by surname and flat without collapsing them', () => {
  const members = [
    { id: 'one', display_name: "Regan D'Souza", flat_label: 'A-104', email: 'one@example.com' },
    { id: 'two', display_name: 'Regan Shah', flat_label: 'A-104', email: 'two@example.com' },
    { id: 'three', display_name: "Regan D'Souza", flat_label: 'A-106', email: 'three@example.com' },
  ];
  expect(searchMembers(members, 'regan')).toHaveLength(3);
  expect(searchMembers(members, '104')).toHaveLength(2);
  expect(searchMembers(members, 'shah').map(item => item.id)).toEqual(['two']);
  expect(searchMembers(members, 'three@').map(item => item.id)).toEqual(['three']);
  expect(memberIdentity({ display_name: 'Regan Shah', flat_label: '104', phone: '9000000001', email: 'hidden@example.com' }))
    .toBe('Regan Shah (104) · 9000000001');
});

it('reviews pasted invitation addresses and ignores duplicates', () => {
  expect(parseInviteEmails(' A@example.com\nb@example.com,not-an-email;a@example.com ', ['b@example.com']))
    .toEqual({ valid: ['a@example.com'], invalid: ['not-an-email'], duplicate: ['b@example.com', 'a@example.com'] });
});

it('counts group progress while keeping the current member assignment separate', () => {
  expect(assignmentSummary([
    { assignee_id: 'a', status: 'Done' }, { assignee_id: 'b', status: 'Open' },
  ], 'b')).toMatchObject({ count: 2, done: 1, mine: { assignee_id: 'b', status: 'Open' }, label: '1 of 2 Done' });
});
