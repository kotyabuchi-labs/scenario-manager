import { Suspense } from 'react';
import { AuthSessionMissingError } from '@supabase/supabase-js';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import ScenarioDetailError from '../../(browse)/[id]/error.spa';
import * as adapter from '../adapter';
import { ScenarioDetailView } from './ScenarioDetailView';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { createTestQueryClient } from '@/__tests__/helpers/queryClient';
import { err } from '@/types/result';

import type { ErrorComponent } from 'next/dist/client/components/error-boundary';

const { getUser, maybeSingle } = vi.hoisted(() => ({
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock('../adapter');
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: () => ({ maybeSingle }),
  }),
}));

const setUp = () => {
  // React はエラー境界が受けた例外も console.error に出す
  vi.spyOn(console, 'error').mockImplementation(() => {});
};
const tearDown = () => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
};
beforeEach(setUp);
afterEach(tearDown);
const forEachCase = createForEachCase({ setUp, tearDown });

const authFailure = () =>
  getUser.mockResolvedValue({
    data: { user: null },
    error: new Error('fetch failed'),
  });
const profileFailure = () => {
  getUser.mockResolvedValue({ data: { user: { id: 'auth' } }, error: null });
  maybeSingle.mockResolvedValue({ data: null, error: { message: 'db' } });
};

/** 詳細を開き、取得の失敗と再試行だけが出ることを確かめる。 */
const expectLoadError = async () => {
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <AppRouterContext value={{} as never}>
        <ErrorBoundary errorComponent={ScenarioDetailError as ErrorComponent}>
          <Suspense>
            <ScenarioDetailView id="01K0000000000000000000SCN1" />
          </Suspense>
        </ErrorBoundary>
      </AppRouterContext>
    </QueryClientProvider>,
  );
  await screen.findByRole('alert');

  expect(screen.getByRole('alert')).toHaveTextContent(
    'シナリオを読み込めませんでした',
  );
  expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
  expect(document.body.textContent).toBe(
    'シナリオを読み込めませんでした再試行',
  );
};

it(
  'シナリオの読み込みに失敗すると、見つからない画面にせず、読み込めなかったことと再試行を出す',
  { meta: { criteria: ['scenarios.detail.error.load-failed'] } },
  async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });
    vi.mocked(adapter.getScenarioDetail).mockResolvedValue(
      err(new Error('db')),
    );
    await expectLoadError();
    expect(adapter.getScenarioDetail).toHaveBeenCalledOnce();
    expect(adapter.getScenarioReviews).not.toHaveBeenCalled();
  },
);

it(
  '利用者を確認できないと、未ログインの表示にせず、取得の失敗と再試行を出す',
  {
    meta: {
      criteria: ['auth.viewer.scenario-detail-unavailable'],
      commonEvidence: ['scenario-detail-viewer-unavailable'],
    },
  },
  () =>
    forEachCase([authFailure, profileFailure], async (fail) => {
      fail();
      await expectLoadError();
      expect(adapter.getScenarioDetail).not.toHaveBeenCalled();
    }),
);
