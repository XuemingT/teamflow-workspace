import { afterEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from './App';
import store from './Kanbas/store';
import { setCurrentUser } from './Kanbas/Account/reducer';
import { getSession } from './Kanbas/teamflowClient';

vi.mock('./Kanbas/teamflowClient', () => ({ getSession: vi.fn(), signin: vi.fn() }));
vi.mock('./TeamFlow/App', () => ({ default: () => <div>Authenticated workspace</div> }));

afterEach(() => {
  store.dispatch(setCurrentUser(null));
  window.location.hash = '';
});

for (const path of ['/', '/Kanbas/Tasks', '/Kanbas/Account/Signup']) {
  test(`unauthenticated route ${path} reaches sign-in`, async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    window.location.hash = `#${path}`;
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Sign in to TeamFlow' })).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe('#/Kanbas/Account/Signin'));
    expect(screen.queryByText('Authenticated workspace')).not.toBeInTheDocument();
  });
}

test('authenticated nested workspace route remains accessible', async () => {
  vi.mocked(getSession).mockResolvedValue({ _id: 'user-1', firstName: 'Alex' });
  window.location.hash = '#/Kanbas/Tasks';
  render(<App />);
  expect(await screen.findByText('Authenticated workspace')).toBeInTheDocument();
  expect(window.location.hash).toBe('#/Kanbas/Tasks');
});
