// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InstallAppSection, useInstallApp } from './InstallApp';

afterEach(cleanup);

function InstallSettings() {
  return <InstallAppSection {...useInstallApp()} />;
}

it('offers installation only when the browser supplies a prompt and reports completion', async () => {
  const user = userEvent.setup();
  render(<InstallSettings />);
  expect(screen.getByText(/Android: open your browser menu/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();

  const event = new Event('beforeinstallprompt', { cancelable: true });
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome: 'accepted' });
  fireEvent(window, event);
  expect(event.defaultPrevented).toBe(true);

  await user.click(await screen.findByRole('button', { name: 'Install app' }));
  expect(event.prompt).toHaveBeenCalledOnce();

  fireEvent(window, new Event('appinstalled'));
  expect(await screen.findByText('Task Tracker is installed on this device.')).toBeTruthy();
});
