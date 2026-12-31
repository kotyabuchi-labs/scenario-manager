import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { isNil } from 'ramda';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { feedbackViewerId } from '../__mocks__/feedbackMocks';
import {
  createCommentAction,
  toggleVoteAction,
  updateStatusAction,
} from '../actions';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import {
  changePostStatus,
  expireSession,
} from '@/__tests__/helpers/feedbackDb';
import {
  card,
  cardTitles,
  createPost,
  detailPane,
  filterPanel,
  MODERATOR,
  setupFeedback,
} from '@/__tests__/helpers/feedbackPages';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';

import type { CommentWithUser, FeedbackDetail } from '../interface';

// 投稿は、画像を保存先から消せたときだけ消える
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    env: { FEEDBACK_SCREENSHOTS: { delete: async () => undefined } },
  }),
}));
vi.mock(
  '@/lib/supabase/server',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseServer,
);
vi.mock(
  '@/lib/supabase/client',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseBrowser,
);
vi.mock('next/link', async (importOriginal) =>
  (await import('@/__tests__/helpers/nextServerMocks')).createLinkMock(
    await importOriginal(),
  ),
);
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  ...(await import('@/__tests__/helpers/nextServerMocks')).navigationMock,
}));
vi.mock(
  'next/cache',
  async () => (await import('@/__tests__/helpers/nextServerMocks')).cacheMock,
);

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

type Status = FeedbackDetail['status'];
type Comment = CommentWithUser;

const mine = {
  userId: feedbackViewerId,
  user: { userId: feedbackViewerId, nickname: '閲覧者', image: null },
};
const hrefOf = ({ feedbackId }: { feedbackId: string }) =>
  `/feedback/${feedbackId}`;
/** 表示の年が省かれない、過ぎた年の日時。番号は日付 */
const dayOf = (day: number) => new Date(Date.UTC(2024, 4, day)).toISOString();

const createComment = (
  number: number,
  content: string,
  overrides: Partial<Comment> = {},
): Comment => ({
  commentId: `01KCMNT${String(number).padStart(19, '0')}`,
  feedbackId: createPost(1, '').feedbackId,
  userId: 'user-rin',
  content,
  isOfficial: false,
  createdAt: dayOf(number),
  updatedAt: dayOf(number),
  user: { userId: 'user-rin', nickname: 'りん', image: null },
  ...overrides,
});

/** 投稿1件の詳細を開く */
const openDetail = async (
  overrides: Parameters<typeof createPost>[2] = {},
  options: Parameters<typeof setupFeedback>[0] = {},
) => {
  const post = createPost(1, '開いた声', overrides);
  return setupFeedback({ url: hrefOf(post), posts: [post], ...options });
};

/** `path` への書き込みの応答を、`release` か `fail` を呼ぶまで返さない */
const holdWrites = (path: string) => {
  const { promise, resolve } = Promise.withResolvers<Response | undefined>();
  const writes: string[] = [];
  return {
    writes,
    release: () => act(async () => resolve(undefined)),
    fail: () =>
      act(async () =>
        resolve(Response.json({ message: 'down' }, { status: 500 })),
      ),
    respond: (request: Request) => {
      const { pathname } = new URL(request.url);
      if (request.method === 'GET' || !pathname.endsWith(path)) return;
      writes.push(request.method);
      return promise;
    },
  };
};
const failWrites = (path: string) => (request: Request) =>
  request.method !== 'GET' && new URL(request.url).pathname.endsWith(path)
    ? Response.json({ message: 'down' }, { status: 500 })
    : undefined;

const header = () => {
  const element = detailPane()
    .getByRole('heading', { level: 1 })
    .closest('header');
  if (isNil(element)) throw new Error('詳細の見出しがありません');
  return within(element);
};
const region = (name: string) =>
  within(detailPane().getByRole('region', { name }));
const voteButton = () => header().getByRole('button', { name: '投票する' });
const editButton = () =>
  detailPane().queryByRole('button', { name: 'このフィードバックを編集' });
const deleteButton = () =>
  detailPane().queryByRole('button', { name: 'このフィードバックを削除' });
const comments = () =>
  region('コメント')
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('p')?.textContent);
const commentInput = () =>
  region('コメント').getByRole('textbox', { name: 'コメント' });
const sendComment = () =>
  region('コメント').getByRole('button', { name: 'コメントする' });
/** 対応の状況で、いまの段階 */
const currentStep = () =>
  region('対応の状況')
    .getAllByRole('listitem')
    .find((item) => item.getAttribute('aria-current') === 'step');

const tearDown = () => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
};
afterEach(tearDown);
const forEachCase = createForEachCase({ setUp: () => undefined, tearDown });

describe('詳細の表示', () => {
  it(
    '状態・種類・題名・投稿者・投稿日・最終更新の日・本文を出す',
    { meta: { criteria: ['feedback.detail.content'] } },
    async () => {
      await openDetail({
        status: 'IN_PROGRESS',
        category: 'UI_UX',
        description: '一段落目です。\n\n二段落目です。',
        user: { userId: 'user-rin', nickname: 'りん', image: null },
        createdAt: dayOf(3),
        updatedAt: dayOf(8),
      });

      expect(
        header().getByRole('heading', { level: 1, name: '開いた声' }),
      ).toBeVisible();
      expect(header().getByText('対応中')).toBeVisible();
      expect(header().getByText('画面・操作性')).toBeVisible();
      expect(header().getByText('りん')).toBeVisible();
      expect(
        header().getByText('2024年5月3日').parentElement,
      ).toHaveTextContent('2024年5月3日に投稿');
      expect(
        header().getByText('2024年5月8日').parentElement,
      ).toHaveTextContent('最終更新 2024年5月8日');
      expect(detailPane().getByText('一段落目です。')).toBeVisible();
      expect(detailPane().getByText('二段落目です。')).toBeVisible();
    },
  );

  it(
    '新規から完了までの5段階と、到達した段階の日を出す',
    { meta: { criteria: ['feedback.detail.progress'] } },
    async () => {
      const steps: [Status, string][] = [
        ['NEW', '新規'],
        ['TRIAGED', '検討中'],
        ['PLANNED', '対応予定'],
        ['IN_PROGRESS', '対応中'],
        ['DONE', '完了'],
      ];
      await forEachCase(steps, async ([status]) => {
        const reached = steps.findIndex(([step]) => step === status);
        await openDetail({
          status,
          createdAt: dayOf(1),
          statusHistory: steps
            .slice(1, reached + 1)
            .map(([step], index) => ({
              status: step,
              changedAt: dayOf(index + 2),
            }))
            .toReversed(),
        });

        const items = region('対応の状況').getAllByRole('listitem');
        expect(items).toHaveLength(steps.length);
        items.forEach((item, index) => {
          expect(item).toHaveTextContent(steps[index]?.[1] ?? '');
          expect(within(item).queryByText(/^2024/)?.textContent).toBe(
            index <= reached ? `2024年5月${index + 1}日` : undefined,
          );
        });
        expect(currentStep()).toBe(items[reached]);
      });
    },
  );

  it('新規の段階の日は、DB の日時を日本時間の日付で出す', async () => {
    await openDetail({ status: 'NEW', createdAt: '2024-05-01T16:11:00+00:00' });

    expect(region('対応の状況').getByText('2024年5月2日')).toBeVisible();
  });

  it(
    '対応しない・重複の投稿には、5段階の代わりにその状態と日を出す',
    { meta: { criteria: ['feedback.detail.closed'] } },
    async () => {
      const closed: [Status, string][] = [
        ['WONT_FIX', '対応しない'],
        ['DUPLICATE', '重複'],
      ];
      await forEachCase(closed, async ([status, label]) => {
        await openDetail({
          status,
          createdAt: dayOf(1),
          statusHistory: [
            { status: 'TRIAGED', changedAt: dayOf(2) },
            { status, changedAt: dayOf(5) },
          ],
        });

        const progress = region('対応の状況');
        expect(progress.getByText(label)).toBeVisible();
        expect(progress.getByText('2024年5月5日')).toBeVisible();
        expect(progress.queryAllByRole('listitem')).toHaveLength(0);
        expect(progress.queryByText('検討中')).not.toBeInTheDocument();
      });
    },
  );

  it(
    '統合された投稿から統合先へ、統合先から統合された投稿へ移れる',
    {
      meta: {
        criteria: [
          'feedback.detail.merged-into-link',
          'feedback.detail.merged-list',
        ],
      },
    },
    async () => {
      const target = createPost(1, '統合先の声');
      const merged = {
        status: 'DUPLICATE',
        mergedIntoId: target.feedbackId,
      } as const;
      const newer = createPost(3, '新しい重複', merged);
      const { follow } = await setupFeedback({
        url: hrefOf(newer),
        posts: [target, newer, createPost(2, '古い重複', merged)],
      });

      await follow(detailPane().getByRole('link', { name: '統合先を見る' }));

      expect(
        header().getByRole('heading', { name: '統合先の声' }),
      ).toBeVisible();
      const links = region('統合された投稿').getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual([
        '古い重複',
        '新しい重複',
      ]);

      const [oldest] = links;
      if (isNil(oldest)) throw new Error('統合された投稿がありません');
      await follow(oldest);

      expect(header().getByRole('heading', { name: '古い重複' })).toBeVisible();
    },
  );

  it(
    '存在しない投稿と、形式の違う ID では、見つからない画面になる',
    { meta: { criteria: ['feedback.detail.not-found'] } },
    async () => {
      const posts = [createPost(1, 'ある声')];
      await forEachCase(
        [hrefOf(createPost(2, '')), '/feedback/abc'],
        async (url) => {
          await expect(setupFeedback({ url, posts })).rejects.toMatchObject({
            digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
          });
        },
      );
    },
  );

  it(
    '条件を変えた一覧から開いた詳細で「一覧に戻る」を押すと、同じ条件の一覧に戻る',
    { meta: { criteria: ['feedback.detail.back-keeps-conditions'] } },
    async () => {
      const target = { category: 'BUG', status: 'DONE', ...mine } as const;
      const { user, follow, openWrittenUrl } = await setupFeedback({
        posts: [
          createPost(1, '票の多いタグの声', { ...target, voteCount: 5 }),
          createPost(2, '新しいタグの声', target),
          createPost(3, '語が違う声', target),
          createPost(4, '他人のタグの声', { ...target, userId: 'other' }),
          createPost(5, '種類が違うタグの声', { ...target, category: 'OTHER' }),
          createPost(6, '状態が違うタグの声', { ...target, status: 'NEW' }),
        ],
      });
      const panel = filterPanel();
      const search = () => screen.getByRole('searchbox');
      const waitForNarrowed = () =>
        waitFor(() =>
          expect(cardTitles()).toEqual(['新しいタグの声', '票の多いタグの声']),
        );
      await user.click(panel.getByRole('radio', { name: /^不具合/ }));
      await user.click(panel.getByRole('checkbox', { name: /^完了/ }));
      await user.click(panel.getByRole('checkbox', { name: /^新規/ }));
      await user.click(panel.getByRole('switch', { name: '自分の投稿だけ' }));
      await user.type(search(), 'タグ{Enter}');
      await user.click(screen.getByRole('radio', { name: '新着順' }));
      await waitForNarrowed();
      await openWrittenUrl();
      await waitForNarrowed();

      await follow(card('新しいタグの声').getByRole('link'));
      await follow(detailPane().getByRole('link', { name: '一覧に戻る' }));

      await waitForNarrowed();
      expect(
        filterPanel().getByRole('radio', { name: /^不具合/ }),
      ).toBeChecked();
      expect(search()).toHaveValue('タグ');
      expect(screen.getByRole('radio', { name: '新着順' })).toBeChecked();
    },
  );

  it(
    '添付の画像を読み込めないと、代わりの文を出す',
    { meta: { criteria: ['feedback.screenshot.load-failed'] } },
    async () => {
      await openDetail({ screenshotUrl: 'feedback-screenshots/missing.png' });
      const failed = 'スクリーンショットを表示できませんでした';
      const image = detailPane().getByAltText('添付されたスクリーンショット');
      expect(detailPane().queryByText(failed)).not.toBeInTheDocument();

      act(() => image.dispatchEvent(new Event('error')));

      expect(detailPane().getByText(failed)).toBeVisible();
      expect(image).not.toBeInTheDocument();
    },
  );
});

describe('閲覧者ごとの違い', () => {
  it(
    '未ログインなら、投稿の中身も投票ボタンも出さずにログインを案内する',
    {
      meta: {
        criteria: [
          'feedback.access.guest-detail-login-required',
          'feedback.vote.access.guest-hidden',
        ],
      },
    },
    async () => {
      const { reload } = await openDetail(
        { description: '見えない本文' },
        { viewer: null },
      );

      expect(
        // 同じ文を、開いた案内のダイアログにも出す
        screen.getByText('フィードバックの詳細を見るにはログインが必要です', {
          selector: 'section > p',
        }),
      ).toBeVisible();
      expect(screen.queryByText('開いた声')).not.toBeInTheDocument();
      expect(screen.queryByText('見えない本文')).not.toBeInTheDocument();
      const votes = () =>
        screen.queryAllByRole('button', { name: '投票する', hidden: true });
      expect(votes()).toHaveLength(0);

      window.history.replaceState(null, '', '/feedback');
      await reload();
      expect(
        screen.getByText('フィードバックを見るにはログインが必要です'),
      ).toBeVisible();
      expect(votes()).toHaveLength(0);
    },
  );

  it(
    '編集は新規と検討中の自分の投稿だけ、削除は新規の自分の投稿と、運営ならどの投稿でもできる',
    {
      meta: {
        criteria: [
          'feedback.access.edit-button-visibility',
          'feedback.access.delete-button-by-role',
        ],
      },
    },
    async () => {
      const own: [Status, { edit: boolean; delete: boolean }][] = [
        ['NEW', { edit: true, delete: true }],
        ['TRIAGED', { edit: true, delete: false }],
        ['PLANNED', { edit: false, delete: false }],
        ['IN_PROGRESS', { edit: false, delete: false }],
        ['DONE', { edit: false, delete: false }],
        ['WONT_FIX', { edit: false, delete: false }],
        ['DUPLICATE', { edit: false, delete: false }],
      ];
      const none = { edit: false, delete: false };
      const cases = [
        ...own.map(([status, shown]) => ({ post: { status, ...mine }, shown })),
        { post: { status: 'NEW' as const }, shown: none },
        ...own.flatMap(([status, { edit }]) => [
          {
            post: { status },
            viewer: MODERATOR,
            shown: { edit: false, delete: true },
          },
          {
            post: { status, ...mine },
            viewer: MODERATOR,
            shown: { edit, delete: true },
          },
        ]),
      ];
      await forEachCase(cases, async ({ post, shown, ...options }) => {
        await openDetail(post, options);
        expect({
          edit: !isNil(editButton()),
          delete: !isNil(deleteButton()),
        }).toEqual(shown);
      });
    },
  );

  it(
    '優先度と「管理者設定」は運営だけに出す',
    {
      meta: {
        criteria: [
          'feedback.access.admin-section-hidden',
          'feedback.access.priority-hidden',
        ],
      },
    },
    async () => {
      const post = { priority: 'HIGH', ...mine } as const;
      const { unmount } = await openDetail(post);
      expect(header().getByRole('heading', { name: '開いた声' })).toBeVisible();
      expect(screen.queryByText(/優先度/)).not.toBeInTheDocument();
      expect(screen.queryByText('管理者設定')).not.toBeInTheDocument();
      unmount();

      await openDetail(post, { viewer: MODERATOR });
      expect(header().getByText('優先度 高')).toBeVisible();
      expect(
        region('管理者設定').getByRole('button', { name: '保存' }),
      ).toBeVisible();
    },
  );
});

describe('取得の失敗', () => {
  /** `isTarget` に当たる読み取りを、`recover` を呼ぶまで失敗させる */
  const failReads = (isTarget: (url: URL) => boolean) => {
    let isDown = true;
    return {
      recover: () => {
        isDown = false;
      },
      respond: (request: Request) =>
        isDown && request.method === 'GET' && isTarget(new URL(request.url))
          ? Response.json({ message: 'down' }, { status: 500 })
          : undefined,
    };
  };
  const failTable = (table: string) =>
    failReads(({ pathname }) => pathname.endsWith(`/${table}`));
  const failureOf = (subject: string) => `${subject}を取得できませんでした`;

  it(
    '本体か閲覧者を読み込めなければ、存在しない扱いにせず、再試行で取り直せる',
    {
      meta: {
        criteria: ['feedback.error.detail-load'],
        commonEvidence: [
          'feedback-detail-load-failure',
          'feedback-detail-load-failure-retry-button',
        ],
      },
    },
    async () => {
      const isDetail = ({ pathname, searchParams }: URL) =>
        pathname.endsWith('/feedbacks') && searchParams.has('feedback_id');
      const isViewer = ({ pathname }: URL) =>
        pathname.endsWith('/rpc/get_current_user');
      await forEachCase([isDetail, isViewer], async (isTarget) => {
        const { recover, respond } = failReads(isTarget);
        const { user } = await openDetail({}, { respond });
        const failure = 'フィードバックを取得できませんでした';
        expect(detailPane().getByText(failure)).toBeVisible();
        const retry = detailPane().getByRole('button', { name: '再試行' });

        await user.click(retry);
        expect(await detailPane().findByText(failure)).toBeVisible();

        recover();
        await user.click(retry);
        expect(
          await detailPane().findByRole('heading', { name: '開いた声' }),
        ).toBeVisible();
        expect(detailPane().queryByText(failure)).not.toBeInTheDocument();
      });
    },
  );

  it(
    'コメントだけを取得できなければ、0件とは出さずにコメントの節で取り直せる',
    {
      meta: {
        criteria: ['feedback.error.comments-load'],
        commonEvidence: [
          'feedback-detail-comments-failure',
          'feedback-detail-comments-failure-retry-button',
        ],
      },
    },
    async () => {
      const { recover, respond } = failTable('feedback_comments');
      const { user } = await openDetail(
        { comments: [createComment(1, '賛成です')] },
        { respond },
      );
      const section = region('コメント');
      const failure = failureOf('コメント');
      expect(section.getByText(failure)).toBeVisible();
      expect(section.queryByText('まだコメントはありません')).toBeNull();
      expect(section.queryByText(/^\d+件$/)).toBeNull();
      expect(header().getByRole('heading', { name: '開いた声' })).toBeVisible();

      recover();
      await user.click(section.getByRole('button', { name: '再試行' }));

      await waitFor(() => expect(comments()).toEqual(['賛成です']));
      expect(section.getByText('1件')).toBeVisible();
      expect(section.queryByText(failure)).toBeNull();
    },
  );

  it(
    '自分の投票の状態を取得できなければ、押せない票数だけを出し、取り直すとボタンに戻る',
    {
      meta: {
        criteria: ['feedback.error.vote-state-load'],
        commonEvidence: [
          'feedback-detail-vote-state-failure',
          'feedback-detail-vote-state-failure-retry-button',
        ],
      },
    },
    async () => {
      const { recover, respond } = failTable('feedback_votes');
      const { user } = await openDetail(
        { hasVoted: true, voteCount: 12 },
        { respond },
      );
      const failure = failureOf('投票の状態');
      expect(detailPane().getByText(failure)).toBeVisible();
      expect(header().queryByRole('button')).toBeNull();
      expect(header().getByText('12')).toBeVisible();

      recover();
      await user.click(detailPane().getByRole('button', { name: '再試行' }));

      await waitFor(() =>
        expect(voteButton()).toHaveAttribute('aria-pressed', 'true'),
      );
      expect(detailPane().queryByText(failure)).toBeNull();
    },
  );

  it(
    '統合された投稿を取得できなければ、その区画に失敗を出し、取り直すと並べる',
    {
      meta: {
        criteria: ['feedback.error.merged-load'],
        commonEvidence: [
          'feedback-detail-merged-failure',
          'feedback-detail-merged-failure-retry-button',
        ],
      },
    },
    async () => {
      const post = createPost(1, '開いた声');
      const { recover, respond } = failReads(
        ({ pathname, searchParams }) =>
          pathname.endsWith('/feedbacks') && searchParams.has('merged_into_id'),
      );
      const { user } = await setupFeedback({
        url: hrefOf(post),
        posts: [
          post,
          createPost(2, '同じ声', {
            status: 'DUPLICATE',
            mergedIntoId: post.feedbackId,
          }),
        ],
        respond,
      });
      const section = region('統合された投稿');
      const failure = failureOf('統合された投稿');
      expect(section.getByText(failure)).toBeVisible();

      recover();
      await user.click(section.getByRole('button', { name: '再試行' }));

      expect(
        await region('統合された投稿').findByRole('link', { name: '同じ声' }),
      ).toBeVisible();
      expect(section.queryByText(failure)).toBeNull();
    },
  );
});

describe('投票', () => {
  it(
    '対応が終わっていない投稿では、一覧と詳細の両方に票数と投票済みかを示すボタンを出す',
    {
      meta: {
        criteria: [
          'feedback.vote.display.both-places',
          'feedback.vote.a11y.pressed-state',
        ],
      },
    },
    async () => {
      const statuses = ['NEW', 'TRIAGED', 'PLANNED', 'IN_PROGRESS'] as const;
      const votes = [
        { hasVoted: true, voteCount: 12 },
        { hasVoted: false, voteCount: 7 },
      ];
      await forEachCase(
        statuses.flatMap((status) =>
          votes.map((vote) => ({ status, ...vote })),
        ),
        async (post) => {
          const { follow } = await openDetail(post);
          const expectVote = (button: HTMLElement) => {
            expect(button).toHaveAttribute(
              'aria-pressed',
              String(post.hasVoted),
            );
            expect(
              within(button).getByText(String(post.voteCount)),
            ).toBeVisible();
          };
          expectVote(voteButton());

          await follow(detailPane().getByRole('link', { name: '一覧に戻る' }));
          await waitFor(() => expect(cardTitles()).toHaveLength(1));
          expectVote(
            card('開いた声').getByRole('button', { name: '投票する' }),
          );
        },
      );
    },
  );

  it(
    '完了・対応しない・重複の投稿では、一覧でも詳細でもボタンの代わりに票数だけを出す',
    { meta: { criteria: ['feedback.vote.display.closed-count-only'] } },
    async () => {
      const statuses = ['DONE', 'WONT_FIX', 'DUPLICATE'] as const;
      await forEachCase(
        statuses.flatMap((status) =>
          [true, false].map((hasVoted) => ({ status, hasVoted })),
        ),
        async (vote) => {
          const post = createPost(1, '開いた声', { ...vote, voteCount: 12 });
          const expectCountOnly = (place: ReturnType<typeof within>) => {
            expect(place.getByText('12').parentElement).toHaveTextContent(
              /^12票$/,
            );
            expect(place.queryByRole('button')).not.toBeInTheDocument();
          };

          await setupFeedback({ url: hrefOf(post), posts: [post] });
          expectCountOnly(header());
          cleanup();

          await setupFeedback({
            url: `/feedback?statuses=${vote.status}`,
            posts: [post],
          });
          await waitFor(() => expect(cardTitles()).toHaveLength(1));
          expectCountOnly(card('開いた声'));
        },
      );
    },
  );

  it(
    '詳細で投票・取り消しをすると、移動しなくても一覧の同じ投稿が同じ票数になり、一覧に戻っても同じ選択になる',
    { meta: { criteria: ['feedback.vote.display.list-follows-detail'] } },
    async () => {
      await forEachCase(
        [
          { hasVoted: false, voteCount: 3, after: 4 },
          { hasVoted: true, voteCount: 3, after: 2 },
        ],
        async ({ after, ...vote }) => {
          const { user, follow } = await openDetail(vote);
          const row = within(
            await screen.findByRole('navigation', { name: 'フィードバック' }),
          );
          await row.findByText(`投票 ${vote.voteCount}票`);

          await user.click(voteButton());

          expect(await row.findByText(`投票 ${after}票`)).toBeInTheDocument();
          expect(window.location.pathname).not.toBe('/feedback');

          await follow(detailPane().getByRole('link', { name: '一覧に戻る' }));
          const button = await waitFor(() =>
            card('開いた声').getByRole('button', { name: '投票する' }),
          );
          expect(button).toHaveAttribute(
            'aria-pressed',
            String(!vote.hasVoted),
          );
          expect(within(button).getByText(String(after))).toBeVisible();
        },
      );
    },
  );

  it(
    '一覧のカードで投票しても、詳細へは移らない',
    { meta: { criteria: ['feedback.vote.display.button-outside-link'] } },
    async () => {
      const { user } = await setupFeedback({
        posts: [createPost(1, '一覧の声')],
      });
      await waitFor(() => expect(cardTitles()).toHaveLength(1));
      const vote = () =>
        card('一覧の声').getByRole('button', { name: '投票する' });
      expect(vote().closest('a')).toBeNull();

      await user.click(vote());

      await waitFor(() =>
        expect(vote()).toHaveAttribute('aria-pressed', 'true'),
      );
      expect(window.location.pathname).toBe('/feedback');
    },
  );

  it('一覧のカードで投票して取り消すと、票数が1増えてから元に戻る', async () => {
    const { user } = await setupFeedback({
      posts: [createPost(1, '一覧の声', { voteCount: 2 })],
    });
    await waitFor(() => expect(cardTitles()).toHaveLength(1));
    const vote = () =>
      card('一覧の声').getByRole('button', { name: '投票する' });
    expect(vote()).toHaveTextContent(/^2$/);

    await user.click(vote());
    await waitFor(() => expect(vote()).toHaveAttribute('aria-pressed', 'true'));
    expect(vote()).toHaveTextContent(/^3$/);

    await user.click(vote());
    await waitFor(() =>
      expect(vote()).toHaveAttribute('aria-pressed', 'false'),
    );
    expect(vote()).toHaveTextContent(/^2$/);
  });

  it(
    '押すと応答を待たずに票数と選択が変わり、応答までは押し直しても送らず、フォーカスも残る',
    {
      meta: {
        criteria: [
          'feedback.vote.toggle.immediate',
          'feedback.vote.toggle.no-double-submit',
          'feedback.vote.a11y.count-announced',
          'feedback.vote.a11y.pending-keeps-focus',
        ],
      },
    },
    async () => {
      await forEachCase(
        [
          { hasVoted: false, method: 'POST', after: '4', pressed: 'true' },
          { hasVoted: true, method: 'DELETE', after: '2', pressed: 'false' },
        ],
        async ({ hasVoted, method, after, pressed }) => {
          const { writes, release, respond } = holdWrites('/feedback_votes');
          const { user } = await openDetail(
            { hasVoted, voteCount: 3 },
            { respond },
          );
          const button = voteButton();
          const count = within(button).getByText('3');
          expect(count).toHaveAttribute('aria-live', 'polite');

          await user.click(button);

          await waitFor(() => expect(writes).toEqual([method]));
          // 読み上げられるよう、票数を入れる要素は作り直さずに中身だけを変える
          expect(count.textContent).toBe(after);
          expect(button).toContainElement(count);
          expect(button).toHaveAttribute('aria-pressed', pressed);
          expect(button).toHaveAttribute('aria-disabled', 'true');
          // disabled にすると、ブラウザではフォーカスが外れる（jsdom では外れない）
          expect(button).not.toHaveAttribute('disabled');
          expect(button).toHaveFocus();

          await user.click(button);
          await user.keyboard('{Enter}');
          expect(button).toHaveAttribute('aria-pressed', pressed);

          await release();
          await waitFor(() =>
            expect(button).toHaveAttribute('aria-disabled', 'false'),
          );
          expect(writes).toEqual([method]);
          expect(button).toHaveFocus();
          expect(count.textContent).toBe(after);
        },
      );
    },
  );
});

describe('投票の失敗', () => {
  const failed = '投票できませんでした。時間をおいてもう一度お試しください。';

  it(
    '失敗すると、一覧でも詳細でも票数と選択が押す前に戻り、画面のほかの部分は残る',
    { meta: { criteria: ['feedback.vote.error.reverts'] } },
    async () => {
      const post = createPost(1, '開いた声', { voteCount: 3 });
      const cases = [
        {
          url: hrefOf(post),
          vote: voteButton,
          rest: () => header().getByRole('heading', { name: '開いた声' }),
        },
        {
          url: '/feedback',
          vote: () =>
            card('開いた声').getByRole('button', { name: '投票する' }),
          rest: () => card('開いた声').getByRole('heading'),
        },
      ];
      await forEachCase(cases, async ({ url, vote, rest }) => {
        const { fail, respond } = holdWrites('/feedback_votes');
        const { user } = await setupFeedback({ url, posts: [post], respond });
        const button = await waitFor(vote);

        await user.click(button);
        await waitFor(() =>
          expect(button).toHaveAttribute('aria-pressed', 'true'),
        );
        expect(within(button).getByText('4')).toBeVisible();
        await fail();

        await waitFor(() =>
          expect(button).toHaveAttribute('aria-disabled', 'false'),
        );
        expect(button).toHaveAttribute('aria-pressed', 'false');
        expect(within(button).getByText('3')).toBeVisible();
        expect(button).toBeInTheDocument();
        expect(rest()).toBeVisible();
      });
    },
  );

  it(
    'ログインの期限が切れていたら、投票できなかったことを添えたログインの案内を開き、票を元に戻す',
    { meta: { criteria: ['common.login-expired.action-prompt#vote'] } },
    async () => {
      const { user } = await openDetail();
      expireSession();

      await user.click(voteButton());

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'ログインが切れたため、投票できませんでした。ログインしてから、もう一度お試しください。',
      );
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: '投票する', hidden: true }),
        ).toHaveAttribute('aria-pressed', 'false'),
      );
    },
  );

  it(
    'DB の失敗では、内部の事情を出さずに時間をおくよう知らせる',
    { meta: { criteria: ['feedback.vote.error.toast-other#server-failed'] } },
    async () => {
      await forEachCase(
        ['/feedback_votes', '/rpc/get_current_user'],
        async (path) => {
          let isDown = false;
          const { user } = await openDetail(
            {},
            {
              respond: (request) =>
                isDown && new URL(request.url).pathname.endsWith(path)
                  ? Response.json({ message: 'down' }, { status: 500 })
                  : undefined,
            },
          );
          isDown = true;

          await user.click(voteButton());

          expect(await screen.findByText(failed)).toBeVisible();
        },
      );
    },
  );
});

describe('開いている間に対応が終わった投稿への投票', () => {
  it(
    '投票も取り消しもできず、投票が終わったと知らせて、元の票数だけの表示に変わる',
    { meta: { criteria: ['feedback.vote.error.toast-closed'] } },
    async () => {
      await forEachCase([false, true], async (hasVoted) => {
        const { user } = await openDetail({ hasVoted, voteCount: 3 });
        changePostStatus('DONE');
        const button = voteButton();

        await user.click(button);

        expect(
          await screen.findByText('この投稿への投票は終了しました'),
        ).toBeVisible();
        await waitFor(() => expect(button).not.toBeInTheDocument());
        expect(header().getByText('完了')).toBeVisible();
        expect(header().getByText('3')).toBeVisible();
      });
    },
  );
});

describe('投票のサーバーでの検証', () => {
  it(
    '投稿の ID の形式が違うと、エラーを返して票を記録しない',
    { meta: { criteria: ['feedback.vote.validation.invalid-id'] } },
    async () => {
      const { writes, release, respond } = holdWrites('/feedback_votes');
      await release();
      await openDetail({}, { respond });

      expect(await toggleVoteAction('abc')).toEqual({
        success: false,
        error: { message: '無効なフィードバックIDです' },
      });
      expect(writes).toEqual([]);
    },
  );
});

describe('コメント', () => {
  it(
    '1000文字まで受け付ける',
    { meta: { criteria: ['feedback.validation.comment-max'] } },
    async () => {
      const cases = [
        { length: 1000, isAccepted: true },
        { length: 1001, isAccepted: false },
      ];
      await forEachCase(cases, async ({ length, isAccepted }) => {
        const { reload } = await openDetail();
        const content = 'あ'.repeat(length);

        const result = await act(() =>
          createCommentAction(createPost(1, '').feedbackId, content),
        );

        expect(result.success).toBe(isAccepted);
        await reload();
        expect(comments()).toEqual(isAccepted ? [content] : []);
      });
    },
  );

  it(
    '古い順に並べて件数を出し、運営のコメントは「運営チーム」とする',
    {
      meta: {
        criteria: [
          'feedback.comment.order',
          'feedback.comment.count',
          'feedback.comment.official-badge',
        ],
      },
    },
    async () => {
      const none = 'まだコメントはありません';
      const { unmount } = await openDetail();
      expect(region('コメント').getByText('0件')).toBeVisible();
      expect(region('コメント').getByText(none)).toBeVisible();
      unmount();

      await openDetail({
        comments: [
          createComment(3, '三つ目'),
          createComment(1, '一つ目'),
          createComment(2, '運営の返事', {
            isOfficial: true,
            user: { userId: 'user-staff', nickname: '運営の人', image: null },
          }),
        ],
      });

      expect(comments()).toEqual(['一つ目', '運営の返事', '三つ目']);
      expect(region('コメント').getByText('3件')).toBeVisible();
      expect(region('コメント').queryByText(none)).not.toBeInTheDocument();
      const authors = region('コメント')
        .getAllByRole('listitem')
        .map((item) => [
          !isNil(within(item).queryByText('りん')),
          !isNil(within(item).queryByText('運営チーム')),
        ]);
      expect(authors).toEqual([
        [true, false],
        [false, true],
        [true, false],
      ]);
      expect(
        region('コメント').queryByText('運営の人'),
      ).not.toBeInTheDocument();
    },
  );

  it(
    '送ったコメントは、開き直しても最後に出る',
    { meta: { criteria: ['feedback.comment.add-persists'] } },
    async () => {
      const { user, reload } = await openDetail({
        comments: [createComment(1, '前からあるコメント')],
      });

      await user.type(commentInput(), '新しいコメント');
      await user.click(sendComment());
      await waitFor(() => expect(commentInput()).toHaveValue(''));
      await reload();

      expect(comments()).toEqual(['前からあるコメント', '新しいコメント']);
      expect(region('コメント').getByText('閲覧者')).toBeVisible();
    },
  );

  it(
    '送ると応答を待たずに最後に加わり、入力欄が空になる',
    { meta: { criteria: ['feedback.comment.add-immediate'] } },
    async () => {
      const { writes, release, respond } = holdWrites('/feedback_comments');
      const { user } = await openDetail(
        {
          comments: [
            createComment(1, '前からあるコメント'),
            // 端末の時計が遅れていても、送ったコメントを最後に出す
            createComment(2, '時計より先のコメント', {
              createdAt: '2999-01-01T00:00:00.000Z',
            }),
          ],
        },
        { respond },
      );

      await user.type(commentInput(), '新しいコメント');
      await user.click(sendComment());

      await waitFor(() => expect(writes).toEqual(['POST']));
      expect(comments()).toEqual([
        '前からあるコメント',
        '時計より先のコメント',
        '新しいコメント',
      ]);
      expect(commentInput()).toHaveValue('');
      await release();
    },
  );

  it(
    '送れなかったら、加えたコメントを消し、書いた内容を戻して知らせる',
    { meta: { criteria: ['feedback.error.comment-failed#server-failed'] } },
    async () => {
      const { fail, respond } = holdWrites('/feedback_comments');
      const { user } = await openDetail({}, { respond });
      await user.type(commentInput(), '届かないコメント');
      await user.click(sendComment());
      await waitFor(() => expect(comments()).toEqual(['届かないコメント']));
      // 待つ間に書いたものを、戻す内容で上書きしない
      expect(commentInput()).toHaveAttribute('readonly');

      await fail();

      expect(await region('コメント').findByRole('alert')).toHaveTextContent(
        /^コメントを送れませんでした。時間をおいてもう一度お試しください。$/,
      );
      await waitFor(() => expect(comments()).toEqual([]));
      expect(commentInput()).toHaveValue('届かないコメント');
      expect(commentInput()).not.toHaveAttribute('readonly');
    },
  );

  it(
    '利用者を確認できない障害でも、ログインを求めずに送れなかったと知らせる',
    { meta: { criteria: ['feedback.error.comment-failed#server-failed'] } },
    async () => {
      let isDown = false;
      const { user } = await openDetail(
        {},
        {
          respond: (request) =>
            isDown &&
            new URL(request.url).pathname.endsWith('/get_current_user')
              ? Response.json({ message: 'down' }, { status: 500 })
              : undefined,
        },
      );
      await user.type(commentInput(), '届かないコメント');
      isDown = true;
      await user.click(sendComment());

      expect(await region('コメント').findByRole('alert')).toHaveTextContent(
        /^コメントを送れませんでした。時間をおいてもう一度お試しください。$/,
      );
      await waitFor(() => expect(comments()).toEqual([]));
      expect(commentInput()).toHaveValue('届かないコメント');
    },
  );

  it(
    'ログインが切れていたら案内を開き、ログインし直すと書いた内容が戻って送れる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#feedback-comment',
          'common.login-expired.restore#feedback-comment',
          'common.login-expired.focus#feedback-comment',
          'common.login-expired.discard#feedback-comment',
        ],
      },
    },
    async () => {
      window.localStorage.clear();
      blurDisabledElements();
      const { user, reload } = await openDetail();
      const logInAgain = expireSession();
      await user.type(commentInput(), '切れる前のコメント');
      await user.click(sendComment());

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'ログインが切れたため、コメントを送れませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
      );
      expect(screen.queryByText('ログインが必要です')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'あとで' }));
      await waitFor(() =>
        expect(commentInput()).toHaveValue('切れる前のコメント'),
      );
      await waitFor(() => expect(sendComment()).toHaveFocus());
      expect(region('コメント').queryByRole('alert')).toBeNull();

      logInAgain();
      await reload();
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeVisible();
      expect(commentInput()).toHaveValue('切れる前のコメント');

      // もう一度切れても、同じ画面のままログインし直して送れれば、残した入力は消える
      const logInOnSamePage = expireSession();
      await user.click(sendComment());
      await user.click(await screen.findByRole('button', { name: 'あとで' }));
      expect(window.localStorage.length).toBeGreaterThan(0);
      logInOnSamePage();
      await waitFor(() =>
        expect(commentInput()).toHaveValue('切れる前のコメント'),
      );
      await user.click(sendComment());
      await waitFor(() => expect(comments()).toEqual(['切れる前のコメント']));
      await waitFor(() => expect(window.localStorage).toHaveLength(0));
      await reload();
      expect(commentInput()).toHaveValue('');
    },
  );

  it(
    '運営が送ると「運営チーム」のコメントになる',
    { meta: { criteria: ['feedback.comment.moderator-is-official'] } },
    async () => {
      const { user, reload } = await openDetail({}, { viewer: MODERATOR });

      await user.type(commentInput(), '対応します');
      await user.click(sendComment());
      await waitFor(() => expect(commentInput()).toHaveValue(''));

      const expectOfficial = () => {
        expect(comments()).toEqual(['対応します']);
        const [comment] = region('コメント').getAllByRole('listitem');
        expect(comment).toHaveTextContent('運営チーム');
        expect(
          region('コメント').queryByText('閲覧者'),
        ).not.toBeInTheDocument();
      };
      await waitFor(expectOfficial);
      await reload();
      expectOfficial();
    },
  );

  it(
    '空のままや空白だけでは送れない',
    { meta: { criteria: ['feedback.validation.comment-blank'] } },
    async () => {
      await forEachCase(['', '   '], async (content) => {
        const { writes, release, respond } = holdWrites('/feedback_comments');
        await release();
        const { user, reload } = await openDetail({}, { respond });
        if (content) await user.type(commentInput(), content);
        await user.click(sendComment());

        expect(
          await region('コメント').findByText('コメントを入力してください'),
        ).toBeVisible();
        // 空のコメントを一度見せてから取り消すこともしない
        expect(comments()).toEqual([]);
        expect(writes).toEqual([]);
        await reload();
        expect(comments()).toEqual([]);
      });
    },
  );

  it(
    '上限に達していると、書いた内容を残して理由を出す',
    { meta: { criteria: ['feedback.error.comment-limit'] } },
    async () => {
      const justNow = new Date().toISOString();
      const written = Array.from({ length: 20 }, (_, index) =>
        createComment(index + 1, `済み${index + 1}`, {
          ...mine,
          createdAt: justNow,
        }),
      );
      const { user } = await openDetail({ comments: written });

      await user.type(commentInput(), '21件目');
      await user.click(sendComment());

      expect(await region('コメント').findByRole('alert')).toHaveTextContent(
        'コメントの投稿上限に達しました。しばらくお待ちください。',
      );
      expect(commentInput()).toHaveValue('21件目');
      await waitFor(() => expect(comments()).toHaveLength(20));
    },
  );
});

describe('自分の投稿の編集', () => {
  const openEdit = async (
    overrides: Parameters<typeof openDetail>[0] = {},
    options: Parameters<typeof openDetail>[1] = {},
  ) => {
    const page = await openDetail(
      { category: 'BUG', description: '元の本文', ...mine, ...overrides },
      options,
    );
    const button = editButton();
    if (isNil(button)) throw new Error('編集ボタンがありません');
    await page.user.click(button);
    const dialog = within(
      await screen.findByRole('dialog', { name: 'フィードバックを編集' }),
    );
    return {
      ...page,
      dialog,
      title: dialog.getByRole('textbox', { name: /タイトル/ }),
      description: dialog.getByRole('textbox', { name: /詳細/ }),
      save: dialog.getByRole('button', { name: '更新する' }),
    };
  };

  it(
    '今の内容が入ったダイアログが開き、添付の欄は出ない',
    {
      meta: {
        criteria: [
          'feedback.edit.prefilled',
          'feedback.screenshot.not-in-edit',
        ],
      },
    },
    async () => {
      const { dialog, title, description } = await openEdit();

      expect(dialog.getByRole('radio', { name: '不具合' })).toBeChecked();
      expect(title).toHaveValue('開いた声');
      expect(description).toHaveValue('元の本文');
      expect(dialog.queryByText(/スクリーンショット/)).not.toBeInTheDocument();
    },
  );

  it(
    '保存すると完了を伝えて閉じ、詳細が新しい内容になる。検討中だった投稿は新規に戻る',
    {
      meta: {
        criteria: ['feedback.edit.save', 'feedback.edit.triaged-resets-to-new'],
      },
    },
    async () => {
      const { user, dialog, title, description, save } = await openEdit({
        status: 'TRIAGED',
      });

      await user.click(dialog.getByText('その他'));
      await user.clear(title);
      await user.type(title, '直した題名');
      await user.clear(description);
      await user.type(description, '直した本文');
      await user.click(save);

      expect(
        await dialog.findByText('フィードバックを更新しました。'),
      ).toBeVisible();
      await waitFor(
        () =>
          expect(
            screen.queryByRole('dialog', { name: 'フィードバックを編集' }),
          ).not.toBeInTheDocument(),
        { timeout: 5000 },
      );
      await waitFor(() =>
        expect(
          header().getByRole('heading', { name: '直した題名' }),
        ).toBeVisible(),
      );
      expect(header().getByText('その他')).toBeVisible();
      expect(header().getByText('新規')).toBeVisible();
      expect(detailPane().getByText('直した本文')).toBeVisible();
    },
  );

  it(
    '保存に失敗すると、入力を残して知らせ、もう一度保存できる',
    { meta: { criteria: ['feedback.error.edit-failed-named'] } },
    async () => {
      const fail = failWrites('/feedbacks');
      let isDown = true;
      const { user, dialog, title, save } = await openEdit(
        {},
        { respond: (request) => (isDown ? fail(request) : undefined) },
      );
      await user.type(title, 'を直す');

      await user.click(save);

      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^フィードバックを更新できませんでした。時間をおいてもう一度お試しください。$/,
      );
      expect(title).toHaveValue('開いた声を直す');

      isDown = false;
      // 保存中の表示が終わるのを待つ
      await user.click(await dialog.findByRole('button', { name: '更新する' }));
      expect(
        await dialog.findByText('フィードバックを更新しました。'),
      ).toBeVisible();
    },
  );

  it(
    'ログインが切れていたら案内を開き、ログインし直すと直した内容の入ったダイアログが開く',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#feedback-edit',
          'common.login-expired.restore#feedback-edit',
          'common.login-expired.focus#feedback-edit',
          'common.login-expired.discard#feedback-edit',
        ],
      },
    },
    async () => {
      window.localStorage.clear();
      blurDisabledElements();
      const { user, reload, title, save } = await openEdit();
      const logInAgain = expireSession();
      await user.type(title, 'を直す');
      await user.click(save);

      const prompt = await screen.findByText(
        'ログインが切れたため、フィードバックを更新できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
      );
      expect(prompt).toBeVisible();
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      await user.click(screen.getByRole('button', { name: 'あとで' }));
      await waitFor(() => expect(prompt).not.toBeInTheDocument());
      expect(title).toBeVisible();
      expect(title).toHaveValue('開いた声を直す');
      await waitFor(() => expect(save).toHaveFocus());

      logInAgain();
      await reload();
      const dialog = within(
        await screen.findByRole('dialog', { name: 'フィードバックを編集' }),
      );
      expect(
        screen.getByText('ログインの前に入力していた内容を戻しました'),
      ).toBeInTheDocument();
      expect(dialog.getByRole('textbox', { name: /タイトル/ })).toHaveValue(
        '開いた声を直す',
      );
      expect(dialog.getByRole('textbox', { name: /詳細/ })).toHaveValue(
        '元の本文',
      );

      // もう一度切れても、同じ画面のままログインし直して送れれば、残した入力は消える
      const update = dialog.getByRole('button', { name: '更新する' });
      const logInOnSamePage = expireSession();
      await user.click(update);
      await user.click(await screen.findByRole('button', { name: 'あとで' }));
      expect(window.localStorage.length).toBeGreaterThan(0);
      logInOnSamePage();
      await waitFor(() => expect(update).toHaveFocus());
      await user.click(update);
      expect(
        await dialog.findByText('フィードバックを更新しました。'),
      ).toBeVisible();
      expect(window.localStorage).toHaveLength(0);
      await reload();
      expect(
        screen.queryByText('ログインの前に入力していた内容を戻しました'),
      ).toBeNull();
    },
  );

  it(
    '開いている間に編集できない状態になっていたら、入力を残して理由を出す',
    { meta: { criteria: ['feedback.error.edit-status-changed'] } },
    async () => {
      let isPlanned = false;
      const { user, dialog, title, save } = await openEdit(
        {},
        {
          respond: (request) =>
            isPlanned &&
            new URL(request.url).searchParams.get('select') === 'user_id,status'
              ? Response.json([
                  { user_id: feedbackViewerId, status: 'PLANNED' },
                ])
              : undefined,
        },
      );
      await user.type(title, 'を直す');
      isPlanned = true;

      await user.click(save);

      expect(await dialog.findByRole('alert')).toHaveTextContent(
        '受付中または検討中のフィードバックのみ編集できます',
      );
      expect(title).toHaveValue('開いた声を直す');
    },
  );
});

describe('自分の投稿の削除', () => {
  const openDelete = async (
    options: Parameters<typeof setupFeedback>[0] = {},
  ) => {
    const post = createPost(1, '消す声', mine);
    const page = await setupFeedback({
      url: hrefOf(post),
      posts: [post, createPost(2, '残る声')],
      ...options,
    });
    const button = deleteButton();
    if (isNil(button)) throw new Error('削除ボタンがありません');
    await page.user.click(button);
    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'フィードバックを削除しますか？',
      }),
    );
    return {
      ...page,
      dialog,
      input: dialog.getByRole('textbox'),
      run: dialog.getByRole('button', { name: '削除する' }),
    };
  };
  const dialogIsClosed = () =>
    waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );

  it(
    '「削除する」と入力するまで実行できず、キャンセルすると投稿は残る',
    {
      meta: {
        criteria: ['feedback.delete.confirm-typing', 'feedback.delete.cancel'],
      },
    },
    async () => {
      const { user, dialog, input, run, reload } = await openDelete();
      expect(run).toHaveAttribute('aria-disabled', 'true');
      await user.type(input, '削除す');
      expect(run).toHaveAttribute('aria-disabled', 'true');
      await user.click(run);
      await user.type(input, 'る');
      expect(run).not.toHaveAttribute('aria-disabled');

      await user.click(dialog.getByRole('button', { name: 'キャンセル' }));

      await dialogIsClosed();
      expect(header().getByRole('heading', { name: '消す声' })).toBeVisible();
      await reload();
      expect(header().getByRole('heading', { name: '消す声' })).toBeVisible();
    },
  );

  it(
    '実行すると、削除したことを伝えて一覧に移り、その投稿は一覧に出ない',
    { meta: { criteria: ['feedback.delete.success'] } },
    async () => {
      const { user, input, run } = await openDelete();

      await user.type(input, '削除する');
      await user.click(run);

      expect(
        await screen.findByText('フィードバックを削除しました'),
      ).toBeVisible();
      await waitFor(() => expect(cardTitles()).toEqual(['残る声']));
      expect(window.location.pathname).toBe('/feedback');
    },
  );

  it(
    '失敗すると、確認のダイアログに理由を出し、投稿は残る',
    { meta: { criteria: ['feedback.error.delete-failed-named'] } },
    async () => {
      const { user, dialog, input, run, reload } = await openDelete({
        respond: failWrites('/feedbacks'),
      });

      await user.type(input, '削除する');
      await user.click(run);

      expect(await dialog.findByRole('alert')).toHaveTextContent(
        '投稿を削除できませんでした。時間をおいて再度お試しください',
      );
      await reload();
      expect(header().getByRole('heading', { name: '消す声' })).toBeVisible();
    },
  );
});

describe('運営による削除', () => {
  const openDelete = async (
    overrides: Parameters<typeof createPost>[2] = {},
    options: Parameters<typeof setupFeedback>[0] = {},
  ) => {
    const post = createPost(1, '消す声', overrides);
    const page = await setupFeedback({
      url: hrefOf(post),
      posts: [post, createPost(2, '残る声')],
      viewer: MODERATOR,
      ...options,
    });
    const button = deleteButton();
    if (isNil(button)) throw new Error('削除ボタンがありません');
    await page.user.click(button);
    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'フィードバックを削除しますか？',
      }),
    );
    const reason = () => dialog.queryByRole('textbox', { name: /削除の理由/ });
    return {
      ...page,
      dialog,
      reason,
      /** 理由を書き、「削除する」と入力して実行する */
      run: async (text: string) => {
        const field = reason();
        if (isNil(field)) throw new Error('理由の欄がありません');
        if (text !== '') await page.user.type(field, text);
        await page.user.type(
          dialog.getByRole('textbox', { name: /確認のため/ }),
          '削除する',
        );
        await page.user.click(dialog.getByRole('button', { name: '削除する' }));
      },
    };
  };

  it(
    '理由の欄と、消えるもの・残るものが出る。新規の自分の投稿を消すときは運営でも出ない',
    {
      meta: {
        criteria: [
          'feedback.delete.moderator-reason-required-dialog',
          'feedback.delete.moderator-kept-data',
        ],
      },
    },
    async () => {
      const cases = [
        { post: { status: 'NEW' as const }, hasReason: true },
        { post: { status: 'DONE' as const }, hasReason: true },
        { post: { status: 'TRIAGED' as const, ...mine }, hasReason: true },
        { post: { status: 'NEW' as const, ...mine }, hasReason: false },
      ];
      await forEachCase(cases, async ({ post, hasReason }) => {
        const { user, dialog, reason } = await openDelete(post);
        const field = reason();
        expect(!isNil(field)).toBe(hasReason);
        expect(
          dialog
            .queryAllByRole('term')
            .map((term) => [
              term.textContent,
              term.nextElementSibling?.textContent,
            ]),
        ).toEqual(
          hasReason
            ? [
                ['消える', '投票・コメント・スクリーンショット'],
                ['運営だけに1年間残る', 'タイトル・詳細・投稿者・削除の理由'],
              ]
            : [],
        );
        if (isNil(field)) return;
        expect(field).toHaveAccessibleDescription('0 / 500');
        await user.type(field, '中傷のため');
        expect(field).toHaveAccessibleDescription('5 / 500');
      });
    },
  );

  it(
    '理由を書いて実行すると、どの状態でも、削除したことを伝えて一覧に移り、その投稿は一覧に出ない',
    { meta: { criteria: ['feedback.delete.by-moderator'] } },
    async () => {
      await forEachCase(['NEW', 'DONE'] as const, async (status) => {
        const { run } = await openDelete({ status });

        await run('個人の連絡先が書かれていたため');

        expect(
          await screen.findByText('フィードバックを削除しました'),
        ).toBeVisible();
        await waitFor(() => expect(cardTitles()).toEqual(['残る声']));
        expect(window.location.pathname).toBe('/feedback');
      });
    },
  );

  it(
    '理由が空か空白だけだと、書くよう求めて削除しない',
    { meta: { criteria: ['feedback.error.deletion-reason-required'] } },
    async () => {
      await forEachCase(['', '  {Enter} '], async (text) => {
        const { dialog, reason, run, reload } = await openDelete();

        await run(text);

        expect(
          await dialog.findByText('削除の理由を入力してください'),
        ).toBeVisible();
        expect(reason()).toHaveFocus();
        expect(reason()).toHaveAccessibleDescription(
          `${text.replace('{Enter}', '\n').length} / 500 削除の理由を入力してください`,
        );
        await reload();
        expect(header().getByRole('heading', { name: '消す声' })).toBeVisible();
      });
    },
  );

  it(
    '失敗すると、確認のダイアログに知らせ、書いた理由と投稿は残る',
    {
      meta: {
        criteria: ['feedback.error.moderator-delete-failed-short'],
        commonEvidence: ['feedback-moderator-delete-submit-failed'],
      },
    },
    async () => {
      const { dialog, reason, run, reload } = await openDelete(
        {},
        { respond: failWrites('/rpc/delete_feedback_as_moderator') },
      );

      await run('中傷のため');

      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /^投稿を削除できませんでした$/,
      );
      expect(reason()).toHaveValue('中傷のため');
      expect(
        dialog.getByRole('button', { name: '削除する' }),
      ).not.toHaveAttribute('aria-disabled');
      await reload();
      expect(header().getByRole('heading', { name: '消す声' })).toBeVisible();
    },
  );

  it(
    '利用者を確認できなければ、削除できなかったことに続けて理由を知らせる',
    { meta: { commonEvidence: ['feedback-moderator-delete-submit-viewer'] } },
    async () => {
      const answers = [
        [
          () => Response.json({ message: 'down' }, { status: 500 }),
          '利用者を確認できませんでした。時間をおいて再度お試しください',
        ],
        [
          () => Response.json([]),
          'はじめにプロフィールの登録をお願いします。終わったら、もう一度お試しください',
        ],
      ] as const;
      await forEachCase(answers, async ([answer, reasonText]) => {
        let isOpened = false;
        const { dialog, reason, run } = await openDelete(
          {},
          {
            respond: ({ url }) =>
              isOpened && url.includes('/rpc/get_current_user')
                ? answer()
                : undefined,
          },
        );
        isOpened = true;

        await run('中傷のため');

        expect(await dialog.findByRole('alert')).toHaveTextContent(
          `投稿を削除できませんでした。${reasonText}`,
        );
        expect(reason()).toHaveValue('中傷のため');
      });
    },
  );
});

describe('運営の管理者設定', () => {
  const before = {
    status: 'NEW',
    priority: 'LOW',
    adminNote: '前のメモ',
  } as const;
  const choice = (group: string, name: string) =>
    within(
      region('管理者設定').getByRole('radiogroup', { name: group }),
    ).getByRole('radio', { name });
  const note = () =>
    region('管理者設定').getByRole('textbox', { name: '運営メモ（非公開）' });
  const saveButton = () =>
    region('管理者設定').getByRole('button', { name: /^保存/ });
  /** 状態・優先度・運営メモを変えて保存を押す */
  const changeAndSave = async (
    options: Parameters<typeof setupFeedback>[0] = {},
  ) => {
    const page = await openDetail(before, { viewer: MODERATOR, ...options });
    await page.user.click(choice('ステータスを変更', '対応中'));
    await page.user.click(choice('優先度', '高'));
    await page.user.clear(note());
    await page.user.type(note(), '新しいメモ');
    await page.user.click(saveButton());
    return page;
  };
  const expectShown = (status: string, priority: string, adminNote: string) => {
    expect(header().getByText(status)).toBeVisible();
    expect(header().getByText(`優先度 ${priority}`)).toBeVisible();
    expect(currentStep()).toHaveTextContent(status);
    expect(choice('ステータスを変更', status)).toBeChecked();
    expect(choice('優先度', priority)).toBeChecked();
    expect(note()).toHaveValue(adminNote);
  };

  it(
    '保存すると「保存しました」と出て、開き直しても保存した値のまま',
    {
      meta: {
        criteria: ['feedback.admin.save', 'feedback.admin.save-persists'],
      },
    },
    async () => {
      const { reload } = await changeAndSave();

      expect(
        await region('管理者設定').findByText('保存しました'),
      ).toBeVisible();
      await reload();
      expectShown('対応中', '高', '新しいメモ');
    },
  );

  it(
    '応答を待たずに詳細の状態と対応の状況が変わり、保存中も保存ボタンにフォーカスが残る',
    {
      meta: {
        criteria: [
          'feedback.admin.save-immediate',
          'feedback.a11y.admin-pending-keeps-focus',
        ],
      },
    },
    async () => {
      const { writes, release, respond } = holdWrites('/feedbacks');
      await changeAndSave({ respond });

      await waitFor(() => expect(writes).toEqual(['PATCH']));
      expect(header().getByText('対応中')).toBeVisible();
      expect(currentStep()).toHaveTextContent('対応中');
      expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
      // disabled にすると、ブラウザではフォーカスが外れる（jsdom では外れない）
      expect(saveButton()).not.toHaveAttribute('disabled');
      expect(saveButton()).toHaveFocus();

      await release();
      expect(
        await region('管理者設定').findByText('保存しました'),
      ).toBeVisible();
      expect(saveButton()).toHaveAttribute('aria-disabled', 'false');
      expect(saveButton()).toHaveFocus();
    },
  );

  it(
    '保存の成功と失敗のどちらも、割り込まずに読み上げる欄に出す',
    { meta: { criteria: ['feedback.a11y.admin-result-announced-named'] } },
    async () => {
      const cases = [
        { message: '保存しました' },
        {
          message: '管理者設定を保存できませんでした',
          respond: failWrites('/feedbacks'),
        },
      ];
      await forEachCase(cases, async ({ message, ...options }) => {
        await openDetail(before, { viewer: MODERATOR, ...options });
        // 保存する前からある、まだ空の欄
        const live = region('管理者設定')
          .getAllByText('', { selector: '[aria-live="polite"]' })
          .at(0);

        await act(async () => saveButton().click());

        // 読み上げられるよう、先にある欄の中身だけを変える
        await waitFor(() => expect(live).toHaveTextContent(message));
        expect(live).toHaveAttribute('aria-live', 'polite');
        expect(live).toBeInTheDocument();
      });
    },
  );

  it(
    '運営メモは2000文字まで受け付ける',
    { meta: { criteria: ['feedback.validation.admin-note-max'] } },
    async () => {
      const cases = [
        { length: 2000, isAccepted: true },
        { length: 2001, isAccepted: false },
      ];
      await forEachCase(cases, async ({ length, isAccepted }) => {
        const { reload } = await openDetail(before, { viewer: MODERATOR });
        const adminNote = 'あ'.repeat(length);

        const result = await act(() =>
          updateStatusAction(
            createPost(1, '').feedbackId,
            before.status,
            before.priority,
            adminNote,
          ),
        );

        expect(result.success).toBe(isAccepted);
        await reload();
        expect(note()).toHaveValue(isAccepted ? adminNote : before.adminNote);
      });
    },
  );

  it(
    '失敗すると「管理者設定を保存できませんでした」と出て、値と詳細の状態が保存前に戻る',
    {
      meta: {
        criteria: ['feedback.error.admin-save-failed-named#server-failed'],
      },
    },
    async () => {
      await changeAndSave({ respond: failWrites('/feedbacks') });

      expect(
        await region('管理者設定').findByText(
          '管理者設定を保存できませんでした',
        ),
      ).toBeVisible();
      await waitFor(() => expectShown('新規', '低', '前のメモ'));
    },
  );

  it(
    'ログインが切れていたら案内を開き、ログインし直すと変えた内容が戻って保存できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#feedback-admin',
          'common.login-expired.restore#feedback-admin',
          'common.login-expired.focus#feedback-admin',
          'common.login-expired.discard#feedback-admin',
        ],
      },
    },
    async () => {
      window.localStorage.clear();
      blurDisabledElements();
      const { user, reload } = await openDetail(before, { viewer: MODERATOR });
      const logInAgain = expireSession();
      await user.click(choice('ステータスを変更', '対応中'));
      await user.click(choice('優先度', '高'));
      await user.type(note(), 'の続き');
      await user.click(saveButton());

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'ログインが切れたため、管理者設定を保存できませんでした。入力した内容は残っています。',
      );
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      await user.click(screen.getByRole('button', { name: 'あとで' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(saveButton()).toHaveFocus());
      expect(note()).toHaveValue('前のメモの続き');
      // 詳細の表示は、保存できていないので保存前に戻る
      expect(currentStep()).toHaveTextContent('新規');

      logInAgain();
      await reload();
      expect(
        await screen.findByText('ログインの前に入力していた内容を戻しました'),
      ).toBeVisible();
      expect(note()).toHaveValue('前のメモの続き');
      expect(choice('ステータスを変更', '対応中')).toBeChecked();

      // もう一度切れても、同じ画面のままログインし直して保存できれば、残した入力は消える
      const logInOnSamePage = expireSession();
      await user.click(saveButton());
      await user.click(await screen.findByRole('button', { name: 'あとで' }));
      expect(window.localStorage.length).toBeGreaterThan(0);
      logInOnSamePage();
      await waitFor(() => expect(saveButton()).toHaveFocus());
      await user.click(saveButton());
      expect(
        await region('管理者設定').findByText('保存しました'),
      ).toBeVisible();
      expect(window.localStorage).toHaveLength(0);
      await reload();
      expectShown('対応中', '高', '前のメモの続き');
      expect(
        screen.queryByText('ログインの前に入力していた内容を戻しました'),
      ).toBeNull();
    },
  );
});
