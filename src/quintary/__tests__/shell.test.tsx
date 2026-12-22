// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//     http://www.apache.org/licenses/LICENSE-2.0
// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import QuintaryRoot from '../QuintaryRoot';

afterEach(cleanup);

describe('Quintary shell (Gate 1 smoke)', () => {
  it('renders the branded shell: sidebar nav + Love center stage', () => {
    render(<QuintaryRoot />);
    expect(screen.getByText('QUINTARY')).toBeTruthy();
    // Seven navigable panels — drawer + wallpaper are chrome, not panels.
    for (const label of [
      'Love',
      'Lessons',
      'Vault',
      'Graph',
      'Anatomy',
      'ArenaVAI',
      'API vault',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    // Love chat greets on first paint (offline-ready persona copy).
    expect(screen.getByText(/Ask me anything/)).toBeTruthy();
    // Drawer collapsed by default (§6).
    const drawer = screen.getByLabelText('Quintary right drawer');
    expect(drawer.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens the right drawer with its four tabs', async () => {
    render(<QuintaryRoot />);
    fireEvent.click(screen.getByRole('button', { name: 'open panel' }));
    const drawer = screen.getByLabelText('Quintary right drawer');
    await waitFor(() =>
      expect(drawer.getAttribute('aria-hidden')).toBe('false')
    );
    for (const tab of ['browser', 'marketplace', 'theme', 'side chat']) {
      expect(screen.getByRole('tab', { name: tab })).toBeTruthy();
    }
  });

  it('navigates to Lessons: seedLock + 12 lessons + 97 TODO slots', async () => {
    render(<QuintaryRoot />);
    fireEvent.click(screen.getByRole('button', { name: 'Lessons' }));
    await waitFor(() =>
      expect(screen.getByText(/12 lessons · 97 topic slots/)).toBeTruthy()
    );
    expect(screen.getByText(/seedLock v1/)).toBeTruthy();
    // Every unconfirmed sub-slot renders the TODO_TITLE placeholder (R3).
    expect(screen.getAllByText('TODO_TITLE').length).toBe(97);
    // seedLock demo: an unconfirmed write must surface a diff, not apply.
    fireEvent.click(
      screen.getByRole('button', { name: 'attempt seed edit (seedLock demo)' })
    );
    await waitFor(() =>
      expect(
        screen.getByText(/write blocked, review the diff below/)
      ).toBeTruthy()
    );
  });
});
