// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JSDOM } from 'jsdom';

const backend = vi.hoisted(() => ({
  currentUser: null,
  profiles: [],
  groups: [],
  group_members: [],
  group_invitations: [],
  tasks: [],
  task_events: [],
  channels: [],
}));
vi.mock('./supabaseClient', () => ({
  signInWithGoogle: vi.fn(),
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: backend.currentUser } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({}),
    },
    from(table) {
      const q = { table, op:'select', payload:null, filters:[], one:false,
        select() { return this; }, eq(key,value) { this.filters.push(row=>row[key]===value); return this; },
        in(key,values) { this.filters.push(row=>values.includes(row[key])); return this; },
        order() { return this; }, single() { this.one=true; return this; },
        upsert(value) { this.op='upsert'; this.payload=value; return this; },
        insert(value) { this.op='insert'; this.payload=value; return this; },
        update(value) { this.op='update'; this.payload=value; return this; },
        delete() { this.op='delete'; return this; },
        then(resolve,reject) { return Promise.resolve().then(()=>{
          let rows=backend[this.table].filter(row=>this.filters.every(test=>test(row)));
          if(this.op==='upsert') { if(!backend[this.table].some(row=>row.id===this.payload.id)) backend[this.table].push(this.payload); rows=[this.payload]; }
          if(this.op==='insert') { const row={id:crypto.randomUUID(),...this.payload}; backend[this.table].push(row); rows=[row]; }
          if(this.op==='update') {
            rows.forEach(row=>Object.assign(row,this.payload));
            queueMicrotask(() => backend.channels.forEach(channel => channel.handlers.filter(handler => handler.table === this.table).forEach(handler => handler.callback())));
          }
          if(this.op==='delete') { backend[this.table]=backend[this.table].filter(row=>!rows.includes(row)); }
          return {data:this.one?rows[0]:rows,error:null};
        }).then(resolve,reject); }
      }; return q;
    },
    channel() {
      const channel = { handlers:[], on(_event, options, callback) { this.handlers.push({table:options.table,callback}); return this; }, subscribe() { backend.channels.push(this); return this; } };
      return channel;
    },
    removeChannel(channel) { backend.channels=backend.channels.filter(item=>item!==channel); },
  },
}));
import { SharedApp } from './SharedApp';

beforeEach(() => {
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:new JSDOM('',{url:'http://localhost/'}).window.localStorage});
  localStorage.clear();
  const groupId='11111111-1111-4111-8111-111111111111';
  backend.currentUser={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'a@example.com',user_metadata:{full_name:'Alice'}};
  backend.profiles=[{id:backend.currentUser.id,display_name:'Alice',email:'a@example.com'},{id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',display_name:'Bob',email:'b@example.com'}];
  backend.groups=[{id:groupId,name:'Pilot Club',kind:'Club',owner_id:backend.currentUser.id}];
  backend.group_members=[{group_id:groupId,user_id:backend.currentUser.id},{group_id:groupId,user_id:backend.profiles[1].id}];
  backend.group_invitations=[];
  backend.tasks=[{id:'task-1',group_id:groupId,title:'Book room',details:'Confirm the venue',kind:'Task',assignee_id:backend.currentUser.id,creator_id:backend.currentUser.id,deadline:'2026-12-10',status:'Open'}];
  backend.task_events=[];
  backend.channels=[];
});
afterEach(cleanup);

it('shows a status change to a second signed-in group member',async()=>{
  const person=userEvent.setup();
  const first=render(<SharedApp/>);
  await screen.findByRole('button',{name:'Book room'});
  await person.selectOptions(screen.getByLabelText('Status for Book room'),'Done');
  await waitFor(()=>expect(backend.tasks[0].status).toBe('Done'));
  first.unmount();
  backend.currentUser={id:backend.profiles[1].id,email:'b@example.com',user_metadata:{full_name:'Bob'}};
  render(<SharedApp/>);
  await screen.findByRole('button',{name:'Book room'});
  expect(screen.getByLabelText('Status for Book room').value).toBe('Done');
});

it('updates an already-open second session after a status change',async()=>{
  const person=userEvent.setup();
  const first=render(<SharedApp/>);
  await within(first.container).findByRole('button',{name:'Book room'});
  backend.currentUser={id:backend.profiles[1].id,email:'b@example.com',user_metadata:{full_name:'Bob'}};
  const second=render(<SharedApp/>);
  await within(second.container).findByRole('button',{name:'Book room'});
  await person.selectOptions(within(first.container).getByLabelText('Status for Book room'),'Done');
  await waitFor(()=>expect(within(second.container).getByLabelText('Status for Book room').value).toBe('Done'));
});

it('saves an invitation without showing a form error after the async request',async()=>{
  const person=userEvent.setup();
  render(<SharedApp/>);
  await screen.findByRole('button',{name:'Book room'});
  await person.click(screen.getByRole('button',{name:'Members'}));
  await person.type(screen.getByRole('textbox',{name:'Invite by Google account email'}),'new@example.com');
  await person.click(screen.getByRole('button',{name:'Add invitation'}));
  await waitFor(()=>expect(backend.group_invitations).toEqual([expect.objectContaining({email:'new@example.com'})]));
  expect((await screen.findByRole('status')).textContent).toContain('Invitation saved for new@example.com');
  expect(screen.getByRole('textbox',{name:'Invite by Google account email'}).value).toBe('');
});

it('distinguishes members with the same display name in the task list',async()=>{
  backend.profiles[1].display_name='Alice';
  backend.tasks[0].assignee_id=backend.profiles[1].id;
  render(<SharedApp/>);
  await screen.findByRole('button',{name:'Book room'});
  expect(screen.getByText('Alice · b@example.com')).toBeTruthy();
});
