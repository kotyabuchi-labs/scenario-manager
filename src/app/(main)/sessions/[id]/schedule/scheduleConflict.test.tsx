import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { findLastSavedAt } from './scheduleConflict';

import {
  actionBar,
  HOST,
  openSchedulePage,
  SUBMITTED_AT,
  submittedByAll,
} from '@/__tests__/helpers/schedulePages';
import { getCurrentUserId } from '@/lib/currentUser';
import { createDbClient } from '@/lib/supabase/server';
import { ok } from '@/types/result';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => router,
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T12:00+09:00'));
  return () => {
    vi.useRealTimers();
    vi.resetAllMocks();
  };
});

describe('ほかの画面で先に保存されていたとき', () => {
  it(
    '提出も確定も受け付けられず、先に保存されたことと開き直すことを案内し、選んだ時間帯は残る',
    { meta: { criteria: ['sessions.schedule.error.conflict'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(getCurrentUserId).mockResolvedValue(ok(HOST));
      const removeButtons = () =>
        screen
          .getAllByRole('button', { name: /を削除$/ })
          .map((button) => button.getAttribute('aria-label'));

      for (const { page, save, failure } of [
        {
          page: 'submit',
          save: '提出を保存',
          failure: 'スケジュールを保存できませんでした。',
        },
        {
          page: 'confirm',
          save: '日程を確定',
          failure: '日程を確定できませんでした。',
        },
      ] as const) {
        await openSchedulePage(page, {
          submissions: submittedByAll(
            ['12-12T19:00', '12-12T22:00'],
            ['12-13T19:00', '12-13T22:00'],
          ),
          confirmed: [
            ['12-12T19:00', '12-12T22:00'],
            ['12-13T19:00', '12-13T22:00'],
          ],
        });
        const rpc = vi.fn().mockResolvedValue({
          data: null,
          error: { code: 'PT409', message: 'Saved from another screen' },
        });
        Object.assign(await createDbClient(), { rpc });

        await user.click(
          screen.getByRole('button', { name: /^12\/12 .*を削除$/ }),
        );
        const kept = removeButtons();
        await user.click(actionBar().getByRole('button', { name: save }));

        expect((await actionBar().findByRole('alert')).textContent).toBe(
          `${failure}ほかの画面で先に保存されています。ページを開き直して、最新の内容を確かめてください`,
        );
        expect(removeButtons()).toEqual(kept);
        await waitFor(() =>
          expect(actionBar().getByRole('button', { name: save })).toBeEnabled(),
        );
        // 画面を開いたときの保存日時を、そのまま DB に渡している
        expect(rpc).toHaveBeenCalledExactlyOnceWith(
          expect.any(String),
          expect.objectContaining({ p_last_saved_at: SUBMITTED_AT }),
        );
      }
    },
  );
});

describe('findLastSavedAt', () => {
  it('最も新しい保存日時を、DB が返した書き方のまま返す', () => {
    const at = (updatedAt: string) => ({ updatedAt });
    expect(findLastSavedAt([])).toBeNull();
    expect(
      findLastSavedAt([
        at('2026-12-10T03:00:00.123456+00:00'),
        at('2026-12-10T12:30:00.654321+09:00'),
        at('2026-12-10T03:10:00+00:00'),
      ]),
    ).toBe('2026-12-10T12:30:00.654321+09:00');
  });
});
