import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import ErrorPage from './error';
import UserProfilePage from './page';

import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { ok } from '@/types/result';

vi.mock(
  '@/lib/currentUser',
  () => import('@/__tests__/helpers/unavailableViewer'),
);
vi.mock('./adapter', () => ({
  getHostedRecruitments: async () => ok([]),
  getUserByPageId: async () =>
    ok({
      userId: 'user-1',
      userName: 'tester',
      nickname: 'テストユーザー',
      bio: null,
      image: null,
      createdAt: '2026-10-31T15:00:00+00:00',
      lastloginAt: null,
    }),
  getUserPlayRecords: async () => ok({ records: [], isLimited: false }),
  getCompletedPlays: async () => ok([]),
  getUserReviews: async () => ok([]),
}));
vi.mock('./_components/UserDetailContent', () => ({
  UserDetailContent: () => <p>プロフィールの中身</p>,
}));

it(
  '見ている人を確認できないと、公開プロフィールの代わりに、取得できなかったことと再試行を出す',
  { meta: { criteria: ['users.page.viewer-check-failed'] } },
  async () => {
    await renderRoute(
      () => UserProfilePage({ params: Promise.resolve({ id: '%40shiori' }) }),
      ErrorPage,
    );

    expect(screen.queryByText('プロフィールの中身')).toBeNull();
    expect(
      screen.getByText('公開プロフィールを取得できませんでした'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '再試行' })).toBeInTheDocument();
  },
);
