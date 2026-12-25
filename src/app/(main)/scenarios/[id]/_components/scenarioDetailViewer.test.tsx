import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import ScenarioDetailError from '../../(browse)/[id]/error';
import * as adapter from '../adapter';
import { ScenarioDetailView } from './ScenarioDetailView';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';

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
      const opened = await ScenarioDetailView({ id: 'scenario-1' }).then(
        () => null,
        (error: unknown) => error,
      );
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
        'シナリオの取得に失敗しました',
      );
      expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
      expect(document.body.textContent).toBe(
        'シナリオの取得に失敗しました再試行',
      );
      expect(adapter.getScenarioDetail).not.toHaveBeenCalled();
    }),
);
