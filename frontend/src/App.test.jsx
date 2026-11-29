// @vitest-environment jsdom
import React from 'react';
import { beforeEach, afterEach, describe, it, expect } from 'vitest';
import { render, screen, cleanup, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { JSDOM } from 'jsdom';

beforeEach(()=>{
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:new JSDOM('',{url:'http://localhost/'}).window.localStorage});
 localStorage.clear();
 HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
 HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
});
afterEach(cleanup);
describe('task tracker journeys',()=>{
 it('creates a complaint with an owner and deadline and persists it across remount',async()=>{
  const user=userEvent.setup();const app=render(<App/>);
  await user.click(screen.getByRole('button',{name:'New task'}));
  const dialog=within(screen.getByRole('dialog'));
  await user.selectOptions(dialog.getByLabelText('Type'),'Complaint');
  await user.type(dialog.getByLabelText('Title'),'Leaking community tap');
  await user.type(dialog.getByLabelText('Details'),'Repair the tap near the entrance.');
  await user.selectOptions(dialog.getByLabelText('Assigned to'),'Kavita Kulkarni');
  await user.clear(dialog.getByLabelText('Deadline'));
  await user.type(dialog.getByLabelText('Deadline'),'2026-12-10');
  await user.click(dialog.getByRole('button',{name:'Create task'}));
  expect(screen.getByRole('button',{name:'Leaking community tap'})).toBeTruthy();
  const saved=JSON.parse(localStorage.getItem('task-tracker-v1')).tasks[0];
  expect(saved).toMatchObject({type:'Complaint',assignee:'Kavita Kulkarni',deadline:'2026-12-10',status:'Open'});
  app.unmount();render(<App/>);
  expect(screen.getByRole('button',{name:'Leaking community tap'})).toBeTruthy();
 });
 it('updates status directly without opening a task and records the change in history',async()=>{
  const user=userEvent.setup();render(<App/>);
  expect(screen.queryByRole('region',{name:'Confirm event venue details'})).toBeNull();
  await user.selectOptions(screen.getByLabelText('Status for Confirm event venue'),'Done');
  const saved=JSON.parse(localStorage.getItem('task-tracker-v1')).tasks.find(t=>t.id==='venue');
  expect(saved.status).toBe('Done');
  expect(saved.events[0]).toMatchObject({actor:'Ananya Patel',status:'Done',note:'Status changed from Blocked to Done.'});
  await user.click(screen.getByRole('button',{name:'Confirm event venue'}));
  expect(screen.getByText('Status changed from Blocked to Done.')).toBeTruthy();
 });
 it('combines search and Mine filters and can recover from empty results',async()=>{
  const user=userEvent.setup();render(<App/>);
  await user.click(screen.getByLabelText('Mine'));
  expect(screen.queryByRole('button',{name:'Confirm event venue'})).toBeNull();
  expect(screen.getByRole('button',{name:'Repair entrance light'})).toBeTruthy();
  await user.type(screen.getByLabelText('Search tasks'),'nothing-matches');
  expect(screen.getByText('No matching tasks')).toBeTruthy();
  await user.click(screen.getByRole('button',{name:'Clear filters'}));
  expect(screen.getByRole('button',{name:'Confirm event venue'})).toBeTruthy();
 });
 it('saves a meaningful progress note and new status together',async()=>{
  const user=userEvent.setup();render(<App/>);
  await user.click(screen.getByRole('button',{name:'Add update'}));
  const dialog=within(screen.getByRole('dialog'));
  await user.selectOptions(dialog.getByLabelText('Status'),'Done');
  await user.type(dialog.getByLabelText('Progress note'),'Replaced the bulb and tested the light.');
  await user.click(dialog.getByRole('button',{name:'Save update'}));
  expect(screen.getByText('Replaced the bulb and tested the light.')).toBeTruthy();
  expect(screen.getByLabelText('Status for Repair entrance light').value).toBe('Done');
 });
 it('keeps group controls separate from display settings',async()=>{
  const user=userEvent.setup();render(<App/>);
  await user.click(screen.getByRole('button',{name:/Community Club/}));
  let dialog=within(screen.getByRole('dialog'));
  expect(dialog.getByRole('heading',{name:'Group settings'})).toBeTruthy();
  expect(dialog.queryByLabelText('Text size')).toBeNull();
  await user.click(dialog.getByRole('button',{name:'Close dialog'}));
  await user.click(screen.getAllByRole('button',{name:'Settings'})[0]);
  dialog=within(screen.getByRole('dialog'));
  expect(dialog.getByLabelText('Text size').value).toBe('Medium');
  expect(dialog.queryByLabelText('Group name')).toBeNull();
  await user.selectOptions(dialog.getByLabelText('Text size'),'Small');
  await user.click(dialog.getByRole('button',{name:'Save settings'}));
  expect(JSON.parse(localStorage.getItem('task-tracker-v1')).settings.textSize).toBe('Small');
 });});

