import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FeedbackDeletionsError from './(moderation)/feedback/deletions/error';
import FeedbackDetailError from './feedback/[id]/error';
import NotificationsError from './notifications/error';
import ProfileError from './profile/error';
import RecruitmentsError from './recruitments/error';
import ScenarioError from './scenarios/(browse)/[id]/error';
import ScenarioEditError from './scenarios/[id]/edit/error';
import ScenarioNewError from './scenarios/new/error';
import SessionsError from './sessions/error';
import SettingsError from './settings/error';
import UserError from './users/[id]/error';

import type { ErrorComponent } from 'next/dist/client/components/error-boundary';

const router = {
  back: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
};

const FailedPage = () => {
  throw new Error('サーバーでの取得の失敗');
};

describe('画面を取得できなかったときの「再試行」', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // React はエラー境界が受けた例外も console.error に出す
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  // 取得に失敗するのはサーバー側なので、境界の状態を戻すだけでは同じ失敗を描き直すことになる
  it.each<[string, ErrorComponent]>([
    ['通知', NotificationsError as ErrorComponent],
    ['募集', RecruitmentsError as ErrorComponent],
    ['セッション', SessionsError as ErrorComponent],
    ['プロフィール設定', ProfileError as ErrorComponent],
    ['アプリ設定', SettingsError as ErrorComponent],
    ['フィードバック詳細', FeedbackDetailError as ErrorComponent],
    ['削除の記録', FeedbackDeletionsError as ErrorComponent],
    ['公開プロフィール', UserError as ErrorComponent],
    ['シナリオの詳細', ScenarioError as ErrorComponent],
    ['シナリオの編集', ScenarioEditError as ErrorComponent],
    ['シナリオの登録', ScenarioNewError as ErrorComponent],
  ])('%sの画面は、サーバーから取り直す', async (_, errorComponent) => {
    const user = userEvent.setup();
    render(
      <AppRouterContext value={router as never}>
        <ErrorBoundary errorComponent={errorComponent}>
          <FailedPage />
        </ErrorBoundary>
      </AppRouterContext>,
    );

    await user.click(screen.getByRole('button', { name: '再試行' }));

    expect(router.refresh).toHaveBeenCalledOnce();
  });
});
