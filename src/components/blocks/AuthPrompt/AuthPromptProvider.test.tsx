import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { AuthPromptProvider } from './AuthPromptProvider';
import { useAuthPrompt } from './authPromptContext';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('@/context', () => ({ useAuth }));

const Operation = () => {
  const openAuthPrompt = useAuthPrompt();
  return (
    <button type="button" onClick={() => openAuthPrompt({ message: '案内' })}>
      お気に入り
    </button>
  );
};

const App = () => (
  <JotaiProvider>
    <SystemMessage />
    <AuthPromptProvider>
      <Operation />
    </AuthPromptProvider>
  </JotaiProvider>
);

it('利用者を確認できるようになると、確認できなかった知らせが消える', async () => {
  const user = userEvent.setup();
  const viewer = { isAuthenticated: false, isNewUser: false };
  useAuth.mockReturnValue({ ...viewer, isUnavailable: true });
  const { rerender } = render(<App />);
  await user.click(screen.getByRole('button', { name: 'お気に入り' }));
  expect(await screen.findByText(/利用者を確認できませんでした/)).toBeVisible();

  useAuth.mockReturnValue({
    ...viewer,
    isAuthenticated: true,
    isUnavailable: false,
  });
  rerender(<App />);
  await waitFor(() =>
    expect(screen.queryByText(/利用者を確認できませんでした/)).toBeNull(),
  );
});
