import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import NewSessionPage from '../page';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { getAllSystems } from '@/app/(main)/scenarios/adapter';
import SessionsErrorPage from '@/app/(main)/sessions/error';
import { getOwnProfile } from '@/lib/ownProfile';
import { err, ok } from '@/types/result';

vi.mock('../actions');
vi.mock('@/app/(main)/scenarios/adapter');
vi.mock('@/lib/ownProfile');
vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const setUp = () => {
  vi.resetAllMocks();
  vi.mocked(getOwnProfile).mockResolvedValue({
    status: 'registered',
    user: { userId: 'user-1', userName: 'akane', nickname: 'あかね' },
  } as Awaited<ReturnType<typeof getOwnProfile>>);
  vi.mocked(getAllSystems).mockResolvedValue(ok([]));
};
beforeEach(setUp);
const forEachCase = createForEachCase({ setUp, tearDown: () => {} });
const failure = new Error('relation is down');

it(
  '本人の情報かシステムの一覧を取得できなければ、作成フォームを出さずに、取得に失敗したことと再試行を出す',
  { meta: { criteria: ['sessions.new.error.required-data'] } },
  async () => {
    await forEachCase(
      [
        [
          () =>
            vi.mocked(getOwnProfile).mockResolvedValue({
              status: 'unavailable',
              error: failure,
            }),
          '利用者を確認できませんでした',
        ],
        [
          () => vi.mocked(getAllSystems).mockResolvedValue(err(failure)),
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
