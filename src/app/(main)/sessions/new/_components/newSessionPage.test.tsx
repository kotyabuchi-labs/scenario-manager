import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import NewSessionPage from '../page';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { getAllSystems } from '@/app/(main)/scenarios/adapter';
import SessionsErrorPage from '@/app/(main)/sessions/error';
import { getCurrentUser } from '@/db/currentUser';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

import type { UserRow } from '@/db/helpers';

vi.mock('../actions');
vi.mock('@/app/(main)/scenarios/adapter');
vi.mock('@/db/currentUser');
vi.mock('@/lib/currentUser');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const setUp = () => {
  vi.resetAllMocks();
  vi.mocked(getCurrentUserId).mockResolvedValue(ok('user-1'));
  vi.mocked(getCurrentUser).mockResolvedValue(
    ok({ userId: 'user-1', userName: 'akane', nickname: 'あかね' } as UserRow),
  );
  vi.mocked(getAllSystems).mockResolvedValue(ok([]));
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });
const down = err(new Error('relation is down'));

it(
  '本人の情報かシステムの一覧を取得できなければ、作成フォームを出さずに、取得に失敗したことと再試行を出す',
  { meta: { criteria: ['sessions.new.error.required-data'] } },
  async () => {
    await forEachCase(
      [
        [
          () => vi.mocked(getCurrentUser).mockResolvedValue(down),
          '利用者を確認できませんでした',
        ],
        [
          () => vi.mocked(getAllSystems).mockResolvedValue(down),
          'セッションを取得できませんでした',
        ],
      ] as const,
      async ([fail, message]) => {
        fail();
        await renderRoute(NewSessionPage, SessionsErrorPage);

        expect(screen.getByRole('alert')).toHaveTextContent(message);
        expect(screen.getByRole('button', { name: '再試行' })).toBeEnabled();
        expect(screen.queryByText(/relation/)).toBeNull();
        expect(screen.queryByRole('textbox')).toBeNull();
      },
    );

    await forEachCase([null], async () => {
      await renderRoute(NewSessionPage, SessionsErrorPage);
      expect(
        screen.getByRole('textbox', { name: 'セッション名' }),
      ).toBeVisible();
    });
  },
);
