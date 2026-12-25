import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { isSessionManager } from '../../../participantAdapter';
import { RequestCharacterSheetsButton } from './RequestCharacterSheetsButton';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

// ボタンと本物の Action をつなぎ、利用者と権限の確認だけを差し替える
vi.mock('@/lib/currentUser');
vi.mock('../../../participantAdapter');
vi.mock('../../adapter');

const sessionId = '01KD0000000000000000000001';
const UNAVAILABLE =
  '利用者を確認できませんでした。時間をおいて再度お試しください';

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
  vi.mocked(isSessionManager).mockResolvedValue(false);
});

it(
  'キャラシの登録を促せなかったら、促せなかったことに続けて理由を出す',
  { meta: { criteria: ['notifications.remind.error-reason'] } },
  async () => {
    const failures = [
      { prepare: () => {}, reason: 'この操作を行う権限がありません' },
      {
        prepare: () =>
          vi
            .mocked(getCurrentUserId)
            .mockResolvedValueOnce(
              err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
            ),
        reason: 'ログインが必要です',
      },
      {
        prepare: () =>
          vi
            .mocked(getCurrentUserId)
            .mockResolvedValueOnce(
              err({ reason: 'unavailable', message: UNAVAILABLE }),
            ),
        reason: UNAVAILABLE,
      },
    ];
    for (const { prepare, reason } of failures) {
      prepare();
      render(
        <JotaiProvider>
          <SystemMessage />
          <RequestCharacterSheetsButton
            sessionId={sessionId}
            pendingCount={1}
          />
        </JotaiProvider>,
      );
      await userEvent.click(
        screen.getByRole('button', { name: 'キャラシの登録を促す' }),
      );
      expect(
        await screen.findByText(`キャラシの登録を促せませんでした。${reason}`),
      ).toBeVisible();
      cleanup();
    }
  },
);
