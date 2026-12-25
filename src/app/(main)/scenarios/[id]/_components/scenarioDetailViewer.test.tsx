import { AuthSessionMissingError } from '@supabase/supabase-js';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import { isHTTPAccessFallbackError } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import ScenarioDetailError from '../../(browse)/[id]/error';
import * as adapter from '../adapter';
import { ScenarioDetailView } from './ScenarioDetailView';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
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
    rpc: () => ({ select: () => ({ maybeSingle }) }),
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
  const opened = await ScenarioDetailView({ id: 'scenario-1' }).then(
    () => null,
    (error: unknown) => error,
  );
  // 「見つからない」の画面へ進む例外は、エラー境界ではなく not-found が受ける。
  expect(isHTTPAccessFallbackError(opened)).toBe(false);
  const Page = () => {
    if (opened) throw opened;
    return null;
  };
  render(
    <AppRouterContext value={{} as never}>
      <ErrorBoundary errorComponent={ScenarioDetailError as ErrorComponent}>
        <Page />
      </ErrorBoundary>
    </AppRouterContext>,
  );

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
