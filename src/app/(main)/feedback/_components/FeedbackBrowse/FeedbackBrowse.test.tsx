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
import { feedbackListKey } from '../../feedbackQueries';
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

/** 一覧だけの表示と、詳細の横に出す縮めた一覧（詳細を開いているか） */
const LIST_LAYOUTS = [false, true];
/** 取得に成功したときだけ出す、0件の文 */
const SETTLED_TEXT =
  /条件に合うフィードバックはありません|まだフィードバックがありません/;

const listResponse = (title: string) =>
  Response.json({
    feedbacks: [{ ...exampleFeedback, feedbackId: title, title }],
    totalCount: 2,
    userId: feedbackViewerId,
  });
const unavailable = () => new Response(null, { status: 503 });

const renderList = (
  isDetailOpen: boolean,
  ...responses: (Response | Promise<Response>)[]
) => {
  vi.mocked(usePathname).mockReturnValue(
    isDetailOpen ? '/feedback/opened' : '/feedback',
  );
  const fetcher = vi.fn<typeof fetch>();
  for (const response of responses) {
    fetcher.mockReturnValueOnce(Promise.resolve(response));
  }
  const queryClient = createTestQueryClient();
  const { unmount } = render(
    <TwoPaneStateContext.Provider
      value={{
        isDetailOpen,
        isListVisible: true,
        openedInApp: isDetailOpen,
        isWide: true,
      }}
    >
      <FeedbackBrowse
        viewerId={feedbackViewerId}
        isModerator={false}
        counts={feedbackCounts}
        fetcher={fetcher}
      />
    </TwoPaneStateContext.Provider>,
    { wrapper: createQueryTestWrapper({ queryClient }) },
  );
  return { unmount, queryClient };
};

/** 失敗の表示から再試行し、取り直し中の表示になるまで待つ。 */
const retryUntilPending = async () => {
  fireEvent.click(await screen.findByRole('button', { name: '再試行' }));
  expect(await screen.findByRole('button', { name: /再取得中/ })).toBeVisible();
};

describe('FeedbackBrowse', () => {
  it('初回取得中はカードのスケルトンを表示し、取得後に空状態を表示する', async () => {
    vi.mocked(usePathname).mockReturnValue('/feedback');
    const request = Promise.withResolvers<Response>();
    const fetcher = vi.fn<typeof fetch>(() => request.promise);

    render(
      <FeedbackBrowse
        viewerId={feedbackViewerId}
        isModerator={false}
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

  it('検索を確定するまで一覧を変えず、再取得中は表示済みのカードを保持する', async () => {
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
        isModerator={false}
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
    const searchBox = screen.getByRole('searchbox', {
      name: 'フィードバックを検索',
    });
    fireEvent.change(searchBox, { target: { value: 'タグ検索' } });
    expect(card.parentElement).toHaveAttribute('aria-busy', 'false');
    fireEvent.submit(searchBox);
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
          isModerator={false}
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

  it(
    '「もっと見る」に失敗すると、表示済みの投稿を残して失敗を知らせ、再試行で続きを出す',
    {
      meta: {
        criteria: ['feedback.error.list-fetch-failed-short#more'],
        commonEvidence: [
          'feedback-list-load-more-failure',
          'feedback-compact-list-load-more-failure',
        ],
      },
    },
    async () => {
      for (const isDetailOpen of LIST_LAYOUTS) {
        const { unmount } = renderList(
          isDetailOpen,
          listResponse('1件目'),
          unavailable(),
          listResponse('2件目'),
        );
        fireEvent.click(
          await screen.findByRole('button', { name: 'もっと見る' }),
        );

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent(
          'フィードバックの一覧を取得できませんでした',
        );
        expect(screen.getByRole('link', { name: '1件目' })).toBeVisible();
        expect(screen.queryByText(SETTLED_TEXT)).not.toBeInTheDocument();
        expect(screen.queryByText(/ログイン/)).not.toBeInTheDocument();

        fireEvent.click(within(alert).getByRole('button', { name: '再試行' }));
        expect(
          await screen.findByRole('link', { name: '2件目' }),
        ).toBeVisible();
        expect(screen.getByRole('link', { name: '1件目' })).toBeVisible();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        unmount();
      }
    },
  );

  it(
    '一度も取得できないまま再試行にも失敗すると、0件とは違う失敗の表示をもう一度出す',
    {
      meta: {
        commonEvidence: [
          'feedback-list-retry-failure',
          'feedback-compact-list-retry-failure',
        ],
      },
    },
    async () => {
      for (const isDetailOpen of LIST_LAYOUTS) {
        const retried = Promise.withResolvers<Response>();
        const { unmount } = renderList(
          isDetailOpen,
          unavailable(),
          retried.promise,
        );
        await retryUntilPending();
        retried.resolve(unavailable());

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('一覧を取得できませんでした');
        expect(
          await within(alert).findByRole('button', { name: '再試行' }),
        ).toBeVisible();
        expect(screen.queryByText(SETTLED_TEXT)).not.toBeInTheDocument();
        expect(screen.queryByText(/ログイン/)).not.toBeInTheDocument();
        unmount();
      }
    },
  );

  it(
    '続きの再試行にも失敗すると、表示済みの投稿を残して失敗をもう一度出す',
    {
      meta: {
        commonEvidence: [
          'feedback-list-load-more-retry-failure',
          'feedback-compact-list-load-more-retry-failure',
        ],
      },
    },
    async () => {
      for (const isDetailOpen of LIST_LAYOUTS) {
        const retried = Promise.withResolvers<Response>();
        const { unmount } = renderList(
          isDetailOpen,
          listResponse('1件目'),
          unavailable(),
          retried.promise,
        );
        fireEvent.click(
          await screen.findByRole('button', { name: 'もっと見る' }),
        );
        await retryUntilPending();
        retried.resolve(unavailable());
        await screen.findByRole('button', { name: '再試行' });

        expect(await screen.findByRole('alert')).toHaveTextContent(
          '一覧を取得できませんでした',
        );
        expect(screen.getByRole('link', { name: '1件目' })).toBeVisible();
        unmount();
      }
    },
  );

  it(
    '表示済みの一覧の取り直しと、その再試行に失敗すると、投稿を残して失敗をもう一度出す',
    {
      meta: {
        commonEvidence: [
          'feedback-list-refetch-failure',
          'feedback-compact-list-refetch-failure',
        ],
      },
    },
    async () => {
      for (const isDetailOpen of LIST_LAYOUTS) {
        const retried = Promise.withResolvers<Response>();
        const { unmount, queryClient } = renderList(
          isDetailOpen,
          listResponse('1件目'),
          unavailable(),
          retried.promise,
        );
        await screen.findByRole('link', { name: '1件目' });
        // 投票のあとと、詳細を閉じたときに、一覧を取り直す。
        void queryClient.invalidateQueries({ queryKey: feedbackListKey });
        await retryUntilPending();
        retried.resolve(unavailable());
        await screen.findByRole('button', { name: '再試行' });

        expect(await screen.findByRole('alert')).toHaveTextContent(
          '一覧を取得できませんでした',
        );
        expect(screen.getByRole('link', { name: '1件目' })).toBeVisible();
        unmount();
      }
    },
  );
});
