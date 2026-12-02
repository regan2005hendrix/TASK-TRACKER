// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JSDOM } from 'jsdom';

const db = vi.hoisted(() => ({
  currentUser: null, profiles: [], member_contacts: [], groups: [], group_members: [],
  group_invitations: [], group_email_settings: [], role_requests: [], tasks: [], task_assignments: [], task_events: [], task_evidence: [], channels: [],
}));
vi.mock('./supabaseClient', () => ({
  signInWithGoogle: vi.fn(),
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: db.currentUser } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({}),
    },
    from(table) {
      const q = { table, operation: 'select', payload: null, filters: [], one: false,
        select() { return this; }, eq(key, value) { this.filters.push(row => row[key] === value); return this; },
        in(key, values) { this.filters.push(row => values.includes(row[key])); return this; },
        order() { return this; }, single() { this.one = true; return this; }, maybeSingle() { this.one = true; return this; },
        upsert(value) { this.operation = 'upsert'; this.payload = value; return this; },
        insert(value) { this.operation = 'insert'; this.payload = value; return this; },
        update(value) { this.operation = 'update'; this.payload = value; return this; },
        delete() { this.operation = 'delete'; return this; },
        then(resolve, reject) { return Promise.resolve().then(() => {
          let rows = db[this.table].filter(row => this.filters.every(test => test(row)));
          if (this.operation === 'upsert') {
            const value = this.payload;
            if (!db[this.table].some(row => row.id === value.id || row.user_id === value.user_id || row.group_id === value.group_id && this.table === 'group_email_settings')) db[this.table].push(value);
          }
          if (this.operation === 'insert') {
            rows = (Array.isArray(this.payload) ? this.payload : [this.payload]).map(value => ({ id: crypto.randomUUID(), ...(this.table === 'task_assignments' ? { status: 'Open' } : {}), ...value }));
            db[this.table].push(...rows);
            if (this.table === 'task_assignments') rows.forEach(row => {
              const task = db.tasks.find(item => item.id === row.task_id);
              if (task?.kind === 'Complaint') task.complaint_confirmed_at = null;
            });
            queueMicrotask(() => db.channels.forEach(channel => channel.handlers.filter(item => item.table === this.table).forEach(item => item.callback())));
          }
          if (this.operation === 'update') {
            rows.forEach(row => Object.assign(row, this.payload, this.table === 'task_assignments' && this.payload.assignee_id ? { status: 'Open' } : {}));
            queueMicrotask(() => db.channels.forEach(channel => channel.handlers.filter(item => item.table === this.table).forEach(item => item.callback())));
          }
          if (this.operation === 'delete') db[this.table] = db[this.table].filter(row => !rows.includes(row));
          return { data: this.one ? rows[0] || null : rows, error: null };
        }).then(resolve, reject); },
      }; return q;
    },
    rpc(name, args) {
      if (name === 'submit_role_request') {
        const existing = db.role_requests.find(item => item.group_id === args.p_group_id && item.member_id === db.currentUser.id && item.status === 'Pending');
        const request = existing || { id: crypto.randomUUID(), group_id: args.p_group_id, member_id: db.currentUser.id, status: 'Pending' };
        Object.assign(request, { requested_role: args.p_role, wants_task_management: args.p_wants_task_management });
        if (!existing) db.role_requests.push(request);
        return Promise.resolve({ data: request.id, error: null });
      }
      if (name === 'review_role_request') {
        const request = db.role_requests.find(item => item.id === args.p_request_id);
        request.status = args.p_approve ? 'Approved' : 'Declined';
        if (args.p_approve) {
          const member = db.group_members.find(item => item.group_id === request.group_id && item.user_id === request.member_id);
          member.role_label = request.requested_role;
          if (request.wants_task_management) member.can_manage_tasks = true;
        }
        return Promise.resolve({ data: null, error: null });
      }
      if (name === 'review_complaint') {
        const task = db.tasks.find(item => item.id === args.p_task_id);
        const assigned = db.task_assignments.filter(item => item.task_id === task?.id);
        if (task?.kind !== 'Complaint' || task.creator_id !== db.currentUser.id
          || !assigned.length || assigned.some(item => item.status !== 'Done')
          || (!args.p_confirm && !args.p_note.trim())) {
          return Promise.resolve({ data: null, error: { message: 'Complaint review is not allowed' } });
        }
        task.complaint_confirmed_at = args.p_confirm ? new Date().toISOString() : null;
        if (!args.p_confirm) assigned.forEach(item => { item.status = 'Open'; });
        db.task_events.push({ id: crypto.randomUUID(), task_id: task.id, assignment_id: assigned[0].id,
          actor_id: db.currentUser.id, status: args.p_confirm ? 'Done' : 'Open',
          event_type: 'review', note: args.p_confirm ? 'Reporter confirmed fixed.' : `Reporter reopened: ${args.p_note}`,
          created_at: new Date().toISOString() });
        queueMicrotask(() => db.channels.forEach(channel => channel.handlers.filter(item => item.table === 'tasks').forEach(item => item.callback())));
        return Promise.resolve({ data: null, error: null });
      }
      const taskId = crypto.randomUUID();
      const complaint = name === 'submit_group_complaint', meeting = name === 'create_group_meeting';
      db.tasks.push({ id: taskId, group_id: args.p_group_id, title: args.p_title, details: args.p_details, kind: complaint ? 'Complaint' : meeting ? 'Meeting' : args.p_kind, deadline: meeting ? args.p_meeting_date : args.p_deadline, meeting_start_at: args.p_start_at, meeting_end_at: args.p_end_at, creator_id: db.currentUser.id });
      const assignees = complaint ? [db.groups.find(group => group.id === args.p_group_id).owner_id] : args.p_assignees;
      assignees.forEach(assignee_id => db.task_assignments.push({ id: crypto.randomUUID(), task_id: taskId, group_id: args.p_group_id, assignee_id, status: 'Open' }));
      queueMicrotask(() => db.channels.forEach(channel => channel.handlers.filter(item => item.table === 'tasks').forEach(item => item.callback())));
      return Promise.resolve({ data: taskId, error: null });
    },
    storage: { from() { return { createSignedUrls: async () => ({ data: [], error: null }) }; } },
    channel() { const channel = { handlers: [], on(_event, options, callback) { this.handlers.push({ table: options.table, callback }); return this; }, subscribe() { db.channels.push(this); return this; } }; return channel; },
    removeChannel(channel) { db.channels = db.channels.filter(item => item !== channel); },
  },
}));
import { SharedWorkspace } from './SharedWorkspace';

const ownerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const secondId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const thirdId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const groupId = '11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new JSDOM('', { url: 'http://localhost/' }).window.localStorage });
  db.currentUser = { id: ownerId, email: 'owner@example.com', user_metadata: { full_name: 'Regan D Souza' } };
  db.profiles = [
    { id: ownerId, display_name: 'Regan D Souza', avatar_path: null, email: 'owner@example.com' },
    { id: secondId, display_name: 'Regan Shah', avatar_path: null, email: 'second@example.com' },
    { id: thirdId, display_name: 'Regan D Souza', avatar_path: null, email: 'third@example.com' },
  ];
  db.member_contacts = [
    { user_id: ownerId, email: 'owner@example.com', phone: '' },
    { user_id: secondId, email: 'second@example.com', phone: '9000000001' },
    { user_id: thirdId, email: 'third@example.com', phone: '' },
  ];
  db.groups = [{ id: groupId, name: 'Pilot Society', kind: 'Society', owner_id: ownerId }];
  db.group_members = [
    { group_id: groupId, user_id: ownerId, flat_label: 'A-104', role_label: 'Owner', can_manage_tasks: true },
    { group_id: groupId, user_id: secondId, flat_label: 'A-104', role_label: 'Resident', can_manage_tasks: false },
    { group_id: groupId, user_id: thirdId, flat_label: 'A-106', role_label: 'Secretary', can_manage_tasks: true },
  ];
  db.group_invitations = []; db.group_email_settings = []; db.role_requests = []; db.tasks = []; db.task_assignments = []; db.task_events = []; db.task_evidence = []; db.channels = [];
});
afterEach(cleanup);

it('finds duplicate first names by flat and lets the owner assign one task to several members', async () => {
  const person = userEvent.setup();
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New task' });
  await person.click(screen.getByRole('button', { name: 'New task' }));
  await person.type(screen.getByRole('textbox', { name: 'Title' }), 'Sunday meeting');
  await person.type(screen.getByRole('textbox', { name: 'Details' }), 'Confirm the agenda.');
  await person.type(screen.getByLabelText('Deadline'), '2026-12-05');
  await person.type(screen.getByRole('textbox', { name: 'Search members to assign' }), '104');
  expect(within(screen.getByRole('dialog')).getAllByRole('checkbox')).toHaveLength(2);
  await person.click(screen.getByRole('button', { name: 'Select all 2 matching' }));
  expect(screen.getByText('2 of 3 selected')).toBeTruthy();
  await person.click(screen.getByRole('button', { name: 'Create for 2 members' }));
  await waitFor(() => expect(db.task_assignments).toHaveLength(2));
  expect((await screen.findByText('0 of 2 Done')).textContent).toBe('0 of 2 Done');
});

it('does not let the task creator change a second member status', async () => {
  const person = userEvent.setup();
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair light', details: '', kind: 'Task', deadline: '2026-12-05', creator_id: ownerId }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: secondId, status: 'Open' }];
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'Repair light' });
  expect(screen.queryByLabelText('My status for Repair light')).toBeNull();
  await person.click(screen.getByRole('button', { name: 'Repair light' }));
  expect(screen.queryByRole('button', { name: 'Add progress update' })).toBeNull();
});

it('moves a fully done task into history for both group sessions', async () => {
  const person = userEvent.setup();
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair light', details: '', kind: 'Task', deadline: '2026-12-05', creator_id: ownerId }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: secondId, status: 'Open' }];
  const ownerView = render(<SharedWorkspace />);
  await within(ownerView.container).findByRole('button', { name: 'Repair light' });
  db.currentUser = { id: secondId, email: 'second@example.com', user_metadata: { full_name: 'Regan Shah' } };
  const assigneeView = render(<SharedWorkspace />);
  await within(assigneeView.container).findByLabelText('My status for Repair light');
  await person.selectOptions(within(assigneeView.container).getByLabelText('My status for Repair light'), 'Done');
  await waitFor(() => expect(db.task_assignments[0].status).toBe('Done'));
  await waitFor(() => expect(within(ownerView.container).queryByRole('button', { name: 'Repair light' })).toBeNull());
  await person.click(within(ownerView.container).getByRole('button', { name: 'Task history' }));
  expect(within(ownerView.container).getByRole('button', { name: 'Repair light' })).toBeTruthy();
  await person.click(within(assigneeView.container).getByRole('button', { name: 'Task history' }));
  expect(within(assigneeView.container).getByRole('button', { name: 'Repair light' })).toBeTruthy();
});

it('keeps a shared task active until every assignee is done', async () => {
  const person = userEvent.setup();
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair tap', details: '', kind: 'Task', deadline: '2026-12-05', creator_id: ownerId }];
  db.task_assignments = [
    { id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: ownerId, status: 'Done' },
    { id: 'assignment-2', task_id: 'task-1', group_id: groupId, assignee_id: secondId, status: 'Open' },
  ];
  render(<SharedWorkspace />);
  expect(await screen.findByRole('button', { name: 'Repair tap' })).toBeTruthy();
  await person.click(screen.getByRole('button', { name: 'Task history' }));
  expect(screen.queryByRole('button', { name: 'Repair tap' })).toBeNull();
});

it('lets a member leave a note that another group member can read', async () => {
  const person = userEvent.setup();
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair tap', details: '', kind: 'Task', deadline: '2026-12-05', creator_id: ownerId }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: secondId, status: 'Blocked' }];
  const ownerView = render(<SharedWorkspace />);
  await person.click(await within(ownerView.container).findByRole('button', { name: 'Repair tap' }));
  await person.click(within(ownerView.container).getByRole('button', { name: 'Leave a note' }));
  await person.type(screen.getByRole('textbox', { name: 'Note' }), 'An electrician needs to check the wire.');
  await person.click(screen.getByRole('button', { name: 'Post note' }));
  await waitFor(() => expect(db.task_events[0].note).toBe('An electrician needs to check the wire.'));
  db.currentUser = { id: thirdId, email: 'third@example.com', user_metadata: { full_name: 'Regan D Souza' } };
  const secondView = render(<SharedWorkspace />);
  await person.click(await within(secondView.container).findByRole('button', { name: 'Repair tap' }));
  expect(within(secondView.container).getByText('An electrician needs to check the wire.')).toBeTruthy();
  const evidenceArea = secondView.container.querySelector('.evidence');
  const historyArea = secondView.container.querySelector('.history');
  expect(within(evidenceArea).getByText('An electrician needs to check the wire.')).toBeTruthy();
  expect(within(evidenceArea).getByRole('button', { name: 'Leave a note' })).toBeTruthy();
  expect(within(historyArea).queryByText('An electrician needs to check the wire.')).toBeNull();
});

it('creates a meeting with a date and a start-to-end time range', async () => {
  const person = userEvent.setup();
  render(<SharedWorkspace />);
  await person.click(await screen.findByRole('button', { name: 'New task' }));
  await person.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'Meeting');
  await person.type(screen.getByRole('textbox', { name: 'Title' }), 'Monthly committee meeting');
  await person.type(screen.getByLabelText('Meeting date'), '2026-12-05');
  await person.type(screen.getByLabelText('Start time'), '10:00');
  await person.type(screen.getByLabelText('End time'), '11:30');
  await person.click(screen.getByRole('button', { name: 'Select all 3 members' }));
  await person.click(screen.getByRole('button', { name: 'Schedule for 3 members' }));
  await waitFor(() => expect(db.tasks).toHaveLength(1));
  expect(db.tasks[0].kind).toBe('Meeting');
  expect(db.tasks[0].deadline).toBe('2026-12-05');
  expect(new Date(db.tasks[0].meeting_start_at).getHours()).toBe(10);
  expect(new Date(db.tasks[0].meeting_end_at).getHours()).toBe(11);
  expect((await screen.findAllByText(/10:00 am.*11:30 am/i)).length).toBeGreaterThan(0);
});

it('lets the current assignee reassign to a specialist and resets the task to Open', async () => {
  const person = userEvent.setup();
  db.currentUser = { id: secondId, email: 'second@example.com', user_metadata: { full_name: 'Regan Shah' } };
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair tap', details: '', kind: 'Task', deadline: '2026-12-05', creator_id: ownerId }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: secondId, status: 'Done' }];
  render(<SharedWorkspace />);
  await person.click(await screen.findByRole('button', { name: 'Task history' }));
  await person.click(screen.getByRole('button', { name: 'Repair tap' }));
  await person.click(screen.getByRole('button', { name: 'Reassign' }));
  await person.selectOptions(screen.getByRole('combobox', { name: 'New assignee' }), thirdId);
  await person.click(screen.getByRole('button', { name: 'Save reassignment' }));
  await waitFor(() => expect(db.task_assignments[0].assignee_id).toBe(thirdId));
  expect(db.task_assignments[0].status).toBe('Open');
  await person.click(screen.getByRole('button', { name: 'Active tasks' }));
  expect(screen.queryByRole('button', { name: 'Repair tap' })).toBeNull();
});

it('adds a plumber without removing the electrician and reactivates completed work', async () => {
  const person = userEvent.setup();
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair service line', details: '', kind: 'Task', deadline: '2026-12-05', creator_id: ownerId }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: secondId, status: 'Done' }];
  render(<SharedWorkspace />);
  await person.click(await screen.findByRole('button', { name: 'Task history' }));
  await person.click(screen.getByRole('button', { name: 'Repair service line' }));
  await person.click(screen.getByRole('button', { name: 'Add assignee' }));
  await person.click(screen.getByRole('checkbox', { name: /Regan D Souza.*A-106/i }));
  await person.click(screen.getByRole('button', { name: 'Add 1 member' }));
  await waitFor(() => expect(db.task_assignments).toHaveLength(2));
  expect(db.task_assignments.find(item => item.assignee_id === secondId)?.status).toBe('Done');
  expect(db.task_assignments.find(item => item.assignee_id === thirdId)?.status).toBe('Open');
  expect(await screen.findByRole('button', { name: 'Repair service line' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Task history' }).getAttribute('aria-pressed')).toBe('false');
});

it('lets the assigned member reopen their own Done task from Task history', async () => {
  const person = userEvent.setup();
  db.currentUser = { id: secondId, email: 'second@example.com', user_metadata: { full_name: 'Regan Shah' } };
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Check pump again', details: '', kind: 'Task', deadline: '2026-12-05', creator_id: ownerId }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: secondId, status: 'Done' }];
  render(<SharedWorkspace />);
  await person.click(await screen.findByRole('button', { name: 'Task history' }));
  await person.selectOptions(screen.getByLabelText('My status for Check pump again'), 'Open');
  await waitFor(() => expect(db.task_assignments[0].status).toBe('Open'));
  await person.click(screen.getByRole('button', { name: 'Active tasks' }));
  expect(await screen.findByRole('button', { name: 'Check pump again' })).toBeTruthy();
});

it('lets an ordinary member submit a complaint to the owner without task-management access', async () => {
  const person = userEvent.setup();
  db.currentUser = { id: secondId, email: 'second@example.com', user_metadata: { full_name: 'Regan Shah' } };
  render(<SharedWorkspace />);
  await person.click(await screen.findByRole('button', { name: 'New complaint' }));
  expect(screen.queryByRole('button', { name: 'New task' })).toBeNull();
  await person.type(screen.getByRole('textbox', { name: 'Title' }), 'Water supply interrupted');
  await person.type(screen.getByRole('textbox', { name: 'Details' }), 'No water this morning.');
  await person.click(screen.getByRole('button', { name: 'Submit complaint' }));
  await waitFor(() => expect(db.tasks).toHaveLength(1));
  expect(db.tasks[0].kind).toBe('Complaint');
  expect(db.tasks[0].deadline).toBeNull();
  expect(db.task_assignments[0].assignee_id).toBe(ownerId);
});

it('hides unrelated work from an ordinary member while retaining their own complaint', async () => {
  db.group_members[2].can_manage_tasks = false;
  db.currentUser = { id: thirdId, email: 'third@example.com', user_metadata: { full_name: 'Regan D Souza' } };
  db.tasks = [
    { id: 'private-task', group_id: groupId, title: 'Private repair', details: '', kind: 'Task', creator_id: ownerId, deadline: '2026-12-05' },
    { id: 'my-complaint', group_id: groupId, title: 'My water complaint', details: '', kind: 'Complaint', creator_id: thirdId, deadline: null },
  ];
  db.task_assignments = [
    { id: 'assignment-1', task_id: 'private-task', group_id: groupId, assignee_id: secondId, status: 'Open' },
    { id: 'assignment-2', task_id: 'my-complaint', group_id: groupId, assignee_id: ownerId, status: 'Open' },
  ];
  render(<SharedWorkspace />);
  expect(await screen.findByRole('button', { name: 'My water complaint' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Private repair' })).toBeNull();
  expect(screen.getByText('My water complaint')).toBeTruthy();
});

it('waits for the complaint reporter, then confirms or reopens with a reason', async () => {
  const person = userEvent.setup();
  db.currentUser = { id: secondId, email: 'second@example.com', user_metadata: { full_name: 'Regan Shah' } };
  db.tasks = [{ id: 'complaint-1', group_id: groupId, title: 'Water supply interrupted', details: '',
    kind: 'Complaint', creator_id: secondId, deadline: null, complaint_confirmed_at: null }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'complaint-1', group_id: groupId, assignee_id: ownerId, status: 'Done' }];
  render(<SharedWorkspace />);
  await person.click(await screen.findByRole('button', { name: 'Water supply interrupted' }));
  expect(screen.getByText('Waiting for the reporter to confirm the fix')).toBeTruthy();
  await person.click(screen.getByRole('button', { name: 'Confirm fixed' }));
  await waitFor(() => expect(db.tasks[0].complaint_confirmed_at).toBeTruthy());
  expect(await screen.findByText('Reporter confirmed fixed')).toBeTruthy();
  await person.click(screen.getByRole('button', { name: 'Reopen complaint' }));
  await person.type(screen.getByRole('textbox', { name: 'What is still wrong?' }), 'Water is still off on floor three.');
  await person.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reopen complaint' }));
  await waitFor(() => expect(db.task_assignments[0].status).toBe('Open'));
  expect(db.tasks[0].complaint_confirmed_at).toBeNull();
  expect(await screen.findByRole('button', { name: 'Water supply interrupted' })).toBeTruthy();
  expect(screen.getByText(/Reporter reopened: Water is still off on floor three/)).toBeTruthy();
});

it('keeps member access in Members and only role requests and sign out in Profile', async () => {
  const person = userEvent.setup();
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New task' });
  expect(screen.queryByRole('button', { name: 'Create a group' })).toBeNull();
  expect(within(screen.getByLabelText('Current group')).getByRole('option', { name: '+ Create a group' })).toBeTruthy();
  await person.click(screen.getByRole('button', { name: 'Settings' }));
  const settings = screen.getByRole('dialog');
  expect(within(settings).queryByText('Manage member roles')).toBeNull();
  expect(within(settings).queryByText('Sign out')).toBeNull();
  await person.click(screen.getByRole('button', { name: 'Profile' }));
  expect(within(screen.getByRole('dialog')).queryByText(/My role in/)).toBeNull();
  expect(within(screen.getByRole('dialog')).queryByText('Manage member roles')).toBeNull();
  expect(within(screen.getByRole('dialog')).getByText('Role requests')).toBeTruthy();
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' })).toBeTruthy();
  await person.click(screen.getByRole('button', { name: 'Members' }));
  const back = screen.getByRole('button', { name: 'Back to tasks' });
  const heading = screen.getByRole('heading', { name: 'Members' });
  expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await person.click(within((await screen.findByText('Regan Shah')).closest('article')).getByRole('button', { name: 'Edit role and access' }));
  await person.clear(screen.getByRole('textbox', { name: 'Role or title' }));
  await person.type(screen.getByRole('textbox', { name: 'Role or title' }), 'Electrician');
  await person.click(screen.getByRole('checkbox', { name: 'Can create and assign tasks' }));
  await person.click(screen.getByRole('button', { name: 'Save member' }));
  await waitFor(() => expect(db.group_members[1].role_label).toBe('Electrician'));
  expect(db.group_members[1].can_manage_tasks).toBe(true);
});

it('offers an email draft addressed to the exact pending invitee', async () => {
  const person = userEvent.setup();
  db.group_invitations = [{ group_id: groupId, email: 'jude@example.com', flat_label: 'B-107', role_label: '', can_manage_tasks: false }];
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New task' });
  await person.click(screen.getByRole('button', { name: 'Members' }));
  const draft = await screen.findByRole('link', { name: 'Open email draft' });
  expect(decodeURIComponent(draft.getAttribute('href'))).toContain('mailto:jude@example.com?');
  expect(decodeURIComponent(draft.getAttribute('href'))).toContain('sign in with this Google account: jude@example.com');
});

it('lets a member request a title in Profile while their task access stays unchanged until approval', async () => {
  const person = userEvent.setup();
  db.currentUser = { id: secondId, email: 'second@example.com', user_metadata: { full_name: 'Regan Shah' } };
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New complaint' });
  await person.click(screen.getByRole('button', { name: 'Profile' }));
  await person.clear(screen.getByRole('textbox', { name: 'Request a role or title' }));
  await person.type(screen.getByRole('textbox', { name: 'Request a role or title' }), 'Electrician');
  await person.click(screen.getByRole('button', { name: 'Send role request' }));
  await waitFor(() => expect(db.role_requests[0].requested_role).toBe('Electrician'));
  expect(db.group_members[1].role_label).toBe('Resident');
  expect(db.group_members[1].can_manage_tasks).toBe(false);
  expect(screen.queryByRole('button', { name: 'Send role request' })).toBeNull();
  expect(screen.getByText(/pending role request/i)).toBeTruthy();
});

it('keeps access labels and account IDs out of the Members directory', async () => {
  const person = userEvent.setup();
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New task' });
  await person.click(screen.getByRole('button', { name: 'Members' }));
  const directory = document.querySelector('.directory-list');
  expect(directory.textContent).not.toMatch(/Task manager|Account [a-f\d]+|· Owner/);
  expect(directory.textContent).toContain('Secretary');
});

it('shows the flat and building location beside the title under a member name', async () => {
  const person = userEvent.setup();
  db.group_members[1].flat_label = '07 Building C Wing, 109 Floor';
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New task' });
  await person.click(screen.getByRole('button', { name: 'Members' }));
  const row = screen.getByText('Regan Shah').closest('article');
  expect(within(row).getByText('Resident · 07 Building C Wing, 109 Floor')).toBeTruthy();
  expect(within(row).getByRole('button', { name: 'Edit role and access' })).toBeTruthy();
});

it('shows the seven-day request limit after three reviewed requests', async () => {
  const person = userEvent.setup();
  db.currentUser = { id: secondId, email: 'second@example.com', user_metadata: { full_name: 'Regan Shah' } };
  db.role_requests = ['Approved', 'Declined', 'Approved'].map((status, index) => ({
    id: `request-${index}`, group_id: groupId, member_id: secondId,
    requested_role: 'Electrician', wants_task_management: false,
    status, created_at: new Date().toISOString(),
  }));
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New complaint' });
  await person.click(screen.getByRole('button', { name: 'Profile' }));
  expect(screen.getByText(/sent 3 role requests in the last 7 days/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Send role request' })).toBeNull();
});

it('offers Reassign in the assignee status menu', async () => {
  const person = userEvent.setup();
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair tap', details: '', kind: 'Task', creator_id: ownerId, deadline: '2026-12-02' }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: ownerId, status: 'Open' }];
  render(<SharedWorkspace />);
  const picker = await screen.findByRole('combobox', { name: 'My status for Repair tap' });
  expect(within(picker).getByRole('option', { name: 'Reassign…' })).toBeTruthy();
  await person.selectOptions(picker, '__reassign__');
  expect(await screen.findByRole('heading', { name: 'Reassign task' })).toBeTruthy();
  expect(picker.value).toBe('Open');
});

it('clears an application notice after five seconds', async () => {
  const person = userEvent.setup();
  db.tasks = [{ id: 'task-1', group_id: groupId, title: 'Repair tap', details: '', kind: 'Task', creator_id: ownerId, deadline: '2026-12-02' }];
  db.task_assignments = [{ id: 'assignment-1', task_id: 'task-1', group_id: groupId, assignee_id: ownerId, status: 'Open' }];
  render(<SharedWorkspace />);
  const picker = await screen.findByRole('combobox', { name: 'My status for Repair tap' });
  await person.selectOptions(picker, 'In progress');
  expect((await screen.findByRole('status')).textContent).toContain('Your update was saved.');
  await waitFor(() => expect(screen.queryByText('Your update was saved.')).toBeNull(), { timeout: 6200 });
}, 8000);
