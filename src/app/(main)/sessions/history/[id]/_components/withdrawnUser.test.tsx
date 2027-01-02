import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import {
  completedSession,
  mockKeeper,
} from '../../../[id]/__mocks__/detailMocks';
import { getSessionDetail } from '../../../[id]/adapter';
import { loadEndedSessionView } from '../viewModel';
import { EndedSessionDetailContent } from './EndedSessionDetailContent';

import { ok } from '@/types/result';

vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: async () => null }));
vi.mock('../../../[id]/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../[id]/adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../adapter', () => ({ getSessionRecap: vi.fn() }));
vi.mock('@/app/(main)/scenarios/[id]/adapter', () => ({
  getOwnReview: vi.fn(),
  getScenarioReviewStats: async () => ok({ reviewCount: 0, avgRating: null }),
  getUserScenarioPreference: vi.fn(),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/history/${completedSession.gameSessionId}`,
  useSearchParams: () => new URLSearchParams(),
}));

it(
  '終わったセッションの参加者が退会したあとは、役割を残して「退会した利用者」と表示し、利用者のページへのリンクにしない',
  { meta: { criteria: ['settings.withdrawal.done.name#session'] } },
  async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      ok({
        ...completedSession,
        keeper: { userId: mockKeeper.userId, userName: null },
        participants: completedSession.participants.map((participant) =>
          participant.userId === mockKeeper.userId
            ? { ...participant, user: null }
            : participant,
        ),
      }),
    );
    const result = await loadEndedSessionView(completedSession.gameSessionId);
    if (!result.success) throw result.error;
    if (result.data.kind !== 'view') throw new Error('詳細を読めませんでした');

    render(<EndedSessionDetailContent view={result.data.view} />);

    const companions = within(
      screen.getByRole('region', { name: 'いっしょに遊んだ人' }),
    ).getAllByRole('listitem');
    expect(companions).toHaveLength(2);
    expect(companions[0]).toHaveTextContent('退会した利用者');
    expect(companions[0]).toHaveTextContent('GM');
    expect(companions[0]?.querySelector('img')).toBeNull();
    expect(companions[1]).toHaveTextContent('プレイヤーA');

    expect(
      screen.getByText('GM', { selector: 'header span' }),
    ).toHaveTextContent('GM 退会した利用者');
    expect(
      screen
        .getAllByRole('link')
        .filter((link) => link.getAttribute('href')?.startsWith('/users/')),
    ).toEqual([]);
  },
);
