import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import HomePage, { metadata } from './page';
import { getHomeViewModel } from './viewModel';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('./viewModel', () => ({ getHomeViewModel: vi.fn() }));

describe('HomePage', () => {
  it('タブの題名を「ホーム」にする', () => {
    expect(metadata.title).toBe('ホーム');
  });

  it(
    '利用者情報を取得できなかったときは、その旨と再試行を出し、ログインの案内を出さない',
    {
      meta: {
        criteria: ['home.error.profile-load'],
        commonEvidence: ['home-profile-failure', 'home-page-profile-failure'],
      },
    },
    async () => {
      vi.mocked(getHomeViewModel).mockResolvedValue({ kind: 'unavailable' });
      render(await HomePage());

      expect(screen.getByRole('status')).toHaveTextContent(
        '利用者情報を取得できませんでした。時間をおいて再度お試しください',
      );
      expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
      expect(screen.queryByText('ホームはログイン後に利用できます')).toBeNull();
    },
  );
});
