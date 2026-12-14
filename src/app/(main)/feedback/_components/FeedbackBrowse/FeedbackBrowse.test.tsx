import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';

import {
  exampleFeedback,
  feedbackCounts,
  feedbackViewerId,
} from '../../__mocks__/feedbackMocks';
import { FeedbackBrowse } from './FeedbackBrowse';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { TwoPaneStateContext } from '@/components/blocks/TwoPaneLayout';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('@/components/blocks/FeedbackModal', () => ({
  FeedbackModal: () => null,
}));

vi.mock('../../hooks/useVoteToggle', () => ({
  useVoteToggle: (
    _feedbackId: string,
    initialHasVoted: boolean,
    initialVoteCount: number,
  ) => ({
    hasVoted: initialHasVoted,
    voteCount: initialVoteCount,
    isPending: false,
    toggle: vi.fn(),
  }),
}));

describe('FeedbackBrowse', () => {
  it('初回取得中はカードのスケルトンを表示し、取得後に空状態を表示する', async () => {
    vi.mocked(usePathname).mockReturnValue('/feedback');
    const request = Promise.withResolvers<Response>();
    const fetcher = vi.fn<typeof fetch>(() => request.promise);

    render(
      <FeedbackBrowse
        viewerId={feedbackViewerId}
        counts={feedbackCounts}
        fetcher={fetcher}
      />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
        }),
      },
    );

    const loading = screen.getByRole('status', {
      name: 'フィードバックを読み込み中',
    });
    expect(loading).not.toHaveAttribute('aria-busy');
    const cards = within(loading).getAllByRole('article', { hidden: true });
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card).toHaveAttribute('aria-hidden', 'true');
    }
    expect(within(loading).queryByRole('article')).not.toBeInTheDocument();
    const emptyMessage = '条件に合うフィードバックはありません';
    expect(
      screen.queryByRole('heading', { name: emptyMessage }),
    ).not.toBeInTheDocument();

    await act(async () =>
      request.resolve(
        Response.json({
          feedbacks: [],
          totalCount: 0,
          userId: feedbackViewerId,
        }),
      ),
    );

    expect(
      await screen.findByRole('heading', { name: emptyMessage }),
    ).toBeVisible();
    expect(
      screen.queryByRole('status', { name: 'フィードバックを読み込み中' }),
    ).not.toBeInTheDocument();
  });

  it('検索の待機中と再取得中は表示済みのカードを保持する', async () => {
    vi.mocked(usePathname).mockReturnValue('/feedback');
    const request = Promise.withResolvers<Response>();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          feedbacks: [exampleFeedback],
          totalCount: 1,
          userId: feedbackViewerId,
        }),
      )
      .mockImplementationOnce(() => request.promise);

    render(
      <FeedbackBrowse
        viewerId={feedbackViewerId}
        counts={feedbackCounts}
        fetcher={fetcher}
      />,
      {
        wrapper: createQueryTestWrapper({
          queryClient: createTestQueryClient(),
        }),
      },
    );

    const card = await screen.findByRole('article');
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'フィードバックを検索' }),
      { target: { value: 'タグ検索' } },
    );
    expect(card.parentElement).toHaveAttribute('aria-busy', 'true');

    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(
      within(card).getByRole('link', { name: exampleFeedback.title }),
    ).toBeVisible();
    expect(card.parentElement).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.queryByRole('status', { name: 'フィードバックを読み込み中' }),
    ).not.toBeInTheDocument();

    const title = 'タグ検索を改善してほしい';
    await act(async () =>
      request.resolve(
        Response.json({
          feedbacks: [{ ...exampleFeedback, title }],
          totalCount: 1,
          userId: feedbackViewerId,
        }),
      ),
    );

    expect(await screen.findByRole('link', { name: title })).toBeVisible();
    expect(screen.getByRole('article').parentElement).toHaveAttribute(
      'aria-busy',
      'false',
    );
  });

  it('詳細の横では取得済みの一覧を縮め、開いている投稿を選択中にする', async () => {
    vi.mocked(usePathname).mockReturnValue('/feedback');
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        feedbacks: [exampleFeedback],
        totalCount: 1,
        userId: feedbackViewerId,
      }),
    );
    const view = (isDetailOpen: boolean, isListVisible: boolean) => (
      <TwoPaneStateContext.Provider
        value={{
          isDetailOpen,
          isListVisible,
          openedInApp: isDetailOpen,
          isWide: isListVisible,
        }}
      >
        <FeedbackBrowse
          viewerId={feedbackViewerId}
          counts={feedbackCounts}
          fetcher={fetcher}
        />
      </TwoPaneStateContext.Provider>
    );
    const { rerender } = render(view(false, true), {
      wrapper: createQueryTestWrapper({
        queryClient: createTestQueryClient(),
        searchParams: '?category=FEATURE',
      }),
    });

    expect(
      await screen.findByRole('link', { name: exampleFeedback.title }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'みんなのフィードバック' }),
    ).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(1);

    vi.mocked(usePathname).mockReturnValue(
      `/feedback/${exampleFeedback.feedbackId}`,
    );
    rerender(view(true, true));

    const nav = within(
      screen.getByRole('navigation', { name: 'フィードバック' }),
    );
    expect(
      nav.getByRole('link', { name: exampleFeedback.title }),
    ).toHaveAttribute('aria-current', 'page');
    expect(nav.getByText('機能要望 / 未完了 / 投票数順')).toBeVisible();
    expect(nav.getByRole('link', { name: '一覧に戻る' })).toHaveAttribute(
      'href',
      '/feedback?category=FEATURE',
    );
    expect(
      screen.queryByRole('heading', { name: 'みんなのフィードバック' }),
    ).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);

    rerender(view(true, false));

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
