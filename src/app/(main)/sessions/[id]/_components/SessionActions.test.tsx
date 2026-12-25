import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { updateSessionPhaseAction } from '../actions';
import { SessionActions } from './SessionActions';

import { ok } from '@/types/result';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/sessions/session-1',
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('../actions', () => ({
  applyToSessionAction: vi.fn(),
  cancelApplicationAction: vi.fn(),
  cancelSessionAction: vi.fn(),
  completeSessionAction: vi.fn(),
  updateSessionPhaseAction: vi.fn(),
  withdrawFromSessionAction: vi.fn(),
}));

describe('SessionActions', () => {
  it('確認を開き、締め切るを押した時点で募集を締め切る', async () => {
    const user = userEvent.setup();
    vi.mocked(updateSessionPhaseAction).mockResolvedValueOnce(ok(undefined));
    render(
      <SessionActions
        session={mockSession}
        userRole="manager"
        currentUserId={mockSession.creator.userId}
      />,
    );

    await user.click(screen.getByRole('button', { name: '募集を締め切る' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: '募集を締め切りますか？',
    });

    expect(dialog).toHaveAccessibleDescription(
      '締め切ると、新しい参加申請を受け付けなくなります。',
    );
    expect(updateSessionPhaseAction).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: '締め切る' }));
    expect(updateSessionPhaseAction).toHaveBeenCalledExactlyOnceWith(
      mockSession.gameSessionId,
      'PREPARATION',
      mockSession.updatedAt,
    );
  });
});
