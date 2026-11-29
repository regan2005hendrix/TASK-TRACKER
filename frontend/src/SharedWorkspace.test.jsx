// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JSDOM } from 'jsdom';

const db = vi.hoisted(() => ({
  currentUser: null, profiles: [], member_contacts: [], groups: [], group_members: [],
  group_invitations: [], tasks: [], task_assignments: [], task_events: [], task_evidence: [], channels: [],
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
        order() { return this; }, single() { this.one = true; return this; },
        upsert(value) { this.operation = 'upsert'; this.payload = value; return this; },
        insert(value) { this.operation = 'insert'; this.payload = value; return this; },
        update(value) { this.operation = 'update'; this.payload = value; return this; },
        delete() { this.operation = 'delete'; return this; },
        then(resolve, reject) { return Promise.resolve().then(() => {
          let rows = db[this.table].filter(row => this.filters.every(test => test(row)));
          if (this.operation === 'upsert') {
            const value = this.payload;
            if (!db[this.table].some(row => row.id === value.id || row.user_id === value.user_id)) db[this.table].push(value);
          }
          if (this.operation === 'insert') {
            rows = (Array.isArray(this.payload) ? this.payload : [this.payload]).map(value => ({ id: crypto.randomUUID(), ...value }));
            db[this.table].push(...rows);
          }
          if (this.operation === 'update') {
            rows.forEach(row => Object.assign(row, this.payload));
            queueMicrotask(() => db.channels.forEach(channel => channel.handlers.filter(item => item.table === this.table).forEach(item => item.callback())));
          }
          if (this.operation === 'delete') db[this.table] = db[this.table].filter(row => !rows.includes(row));
          return { data: this.one ? rows[0] : rows, error: null };
        }).then(resolve, reject); },
      }; return q;
    },
    rpc(name, args) {
      const taskId = crypto.randomUUID();
      const complaint = name === 'submit_group_complaint';
      db.tasks.push({ id: taskId, group_id: args.p_group_id, title: args.p_title, details: args.p_details, kind: complaint ? 'Complaint' : args.p_kind, deadline: args.p_deadline, creator_id: db.currentUser.id });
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
  db.group_invitations = []; db.tasks = []; db.task_assignments = []; db.task_events = []; db.task_evidence = []; db.channels = [];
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

it('shows an assignee status change in another open group session', async () => {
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
  await waitFor(() => expect(within(ownerView.container).getByText('Done', { selector: 'span' })).toBeTruthy());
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

it('keeps role controls in Settings and sign out in Profile', async () => {
  const person = userEvent.setup();
  render(<SharedWorkspace />);
  await screen.findByRole('button', { name: 'New task' });
  expect(screen.queryByRole('button', { name: 'Create a group' })).toBeNull();
  expect(within(screen.getByLabelText('Current group')).getByRole('option', { name: '+ Create a group' })).toBeTruthy();
  await person.click(screen.getByRole('button', { name: 'Settings' }));
  const settings = screen.getByRole('dialog');
  expect(within(settings).getByText('Roles and permissions')).toBeTruthy();
  expect(within(settings).queryByText('Sign out')).toBeNull();
  await person.click(within(settings).getAllByRole('button', { name: 'Edit' })[1]);
  await person.clear(screen.getByRole('textbox', { name: 'Role or title' }));
  await person.type(screen.getByRole('textbox', { name: 'Role or title' }), 'Electrician');
  await person.click(screen.getByRole('checkbox', { name: 'Can create and assign tasks' }));
  await person.click(screen.getByRole('button', { name: 'Save member' }));
  await waitFor(() => expect(db.group_members[1].role_label).toBe('Electrician'));
  expect(db.group_members[1].can_manage_tasks).toBe(true);
  await person.click(screen.getByRole('button', { name: 'Profile' }));
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' })).toBeTruthy();
});
