import { Suspense } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  guestCategoryCounts,
  scenarios,
  systems,
  tags,
} from '../_components/ScenarioListPanel/fixtures';
import { getAllSystems, getAllTags } from '../adapter';
import ScenarioBrowseLayout from './layout.spa';

import { createQueryTestWrapper } from '@/__tests__/helpers/queryClient';
import { cardNames, filterPanel } from '@/__tests__/helpers/scenarioBrowse';
import { refetchShownScreens } from '@/lib/api/screenQuery';
import { getQueryClient } from '@/lib/queryClient';
import { err, ok } from '@/types/result';

import type * as Navigation from 'next/navigation';
import type { SearchResult } from '../interface';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('../adapter');
vi.mock('@/lib/logger', () => ({ getAppLogger: () => ({ error: vi.fn() }) }));
vi.mock('@/context', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, isNewUser: false }),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ refresh }),
}));

const FAILURE = 'システムとタグの一覧を取得できませんでした';
const failure = err(new Error('relation "tags" does not exist'));
const loadedSystems = ok(systems);
const loadedTags = ok(
  tags.map((tag) => ({ ...tag, color: null, createdAt: '', updatedAt: '' })),
);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getAllSystems).mockResolvedValue(loadedSystems);
  vi.mocked(getAllTags).mockResolvedValue(loadedTags);
  vi.stubGlobal('fetch', async () =>
    Response.json({
      scenarios,
      totalCount: scenarios.length,
      categoryCounts: guestCategoryCounts,
    } satisfies SearchResult),
  );
});

/** 一覧の外枠を開く。ルーターの取り直しでは、画面の読み取りをやり直す */
const openLayout = async () => {
  getQueryClient().clear();
  refresh.mockImplementation(refetchShownScreens);
  const { unmount } = render(
    <Suspense>
      <ScenarioBrowseLayout />
    </Suspense>,
    { wrapper: createQueryTestWrapper({ queryClient: getQueryClient() }) },
  );
  await screen.findByRole('region', { name: 'シナリオ一覧' });
  return { user: userEvent.setup(), unmount };
};

const alert = () => within(screen.getByRole('alert'));

describe('システムとタグの一覧の取得に失敗したとき', () => {
  it(
    'どちらに失敗しても、一覧の代わりに取得できなかったことと「再試行」を出す',
    {
      meta: {
        criteria: ['scenarios.browse.error.master-failed-named'],
        commonEvidence: ['scenario-browse-master-failed'],
      },
    },
    async () => {
      for (const load of [getAllSystems, getAllTags]) {
        vi.mocked(load).mockResolvedValueOnce(failure);
        const { unmount } = await openLayout();
        expect(alert().getByText(FAILURE)).toBeVisible();
        expect(alert().getByRole('button', { name: '再試行' })).toBeVisible();
        // 空の一覧も絞り込みも出さず、内部のエラー文も出さない
        expect(
          screen.getByRole('region', { name: 'シナリオ一覧' }).textContent,
        ).toBe(`${FAILURE}再試行`);
        unmount();
      }
    },
  );

  it(
    '「再試行」で取り直し、また失敗したら知らせを残し、成功すると一覧と絞り込みを出す',
    {
      meta: {
        criteria: ['scenarios.browse.error.master-retry'],
        commonEvidence: ['scenario-browse-master-retry'],
      },
    },
    async () => {
      vi.mocked(getAllTags)
        .mockResolvedValueOnce(failure)
        .mockResolvedValueOnce(failure);
      const { user } = await openLayout();
      const retry = () =>
        user.click(alert().getByRole('button', { name: '再試行' }));

      await retry();
      expect(getAllSystems).toHaveBeenCalledTimes(2);
      expect(getAllTags).toHaveBeenCalledTimes(2);
      expect(alert().getByText(FAILURE)).toBeVisible();

      await waitFor(() =>
        expect(alert().queryByText('再取得中...')).toBeNull(),
      );
      await retry();
      await waitFor(() =>
        expect(cardNames()).toEqual(scenarios.map(({ name }) => name)),
      );
      expect(screen.queryByRole('alert')).toBeNull();
      expect(
        filterPanel().getByRole('checkbox', { name: /^ホラー（/ }),
      ).toBeVisible();
    },
  );
});
