import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Signin from './Kanbas/Account/Signin';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import store from './Kanbas/store';
import { signin } from './Kanbas/teamflowClient';

vi.mock('./Kanbas/teamflowClient', () => ({ signin: vi.fn().mockRejectedValue(new Error('Invalid credentials')) }));

test('sign-in form exposes accessible credentials and submit action', () => {
  render(<MemoryRouter><Provider store={store}><Signin /></Provider></MemoryRouter>);
  expect(screen.getByLabelText('Username')).toHaveAttribute('autocomplete', 'username');
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
});

test('failed login displays feedback and re-enables submission', async () => {
  vi.mocked(signin).mockRejectedValue(new Error('Invalid credentials'));
  render(<MemoryRouter><Provider store={store}><Signin /></Provider></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'user' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('could not sign you in');
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
});
