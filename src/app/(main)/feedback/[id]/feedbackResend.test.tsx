import { screen, waitFor, within } from '@testing-library/react';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { feedbackViewerId } from '../__mocks__/feedbackMocks';
import {
  createCommentAction,
  deleteFeedbackAction,
  deleteFeedbackAsModeratorAction,
  setVoteAction,
  updateStatusAction,
} from '../actions';

import { changePostStatus } from '@/__tests__/helpers/feedbackDb';
import {
  cardTitles,
  createPost,
  detailPane,
  MODERATOR,
  setupFeedback,
} from '@/__tests__/helpers/feedbackPages';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import {
  createFeedbackAction,
  updateFeedbackAction,
} from '@/components/blocks/FeedbackModal/actions';
import { err } from '@/types/result';

// 本物の Server Action を呼び、応答だけを落とせるようにする
vi.mock('../actions', async (importOriginal) => {
  const actions = await importOriginal<typeof import('../actions')>();
  return {
    createCommentAction: vi.fn(actions.createCommentAction),
    deleteFeedbackAction: vi.fn(actions.deleteFeedbackAction),
    deleteFeedbackAsModeratorAction: vi.fn(
      actions.deleteFeedbackAsModeratorAction,
    ),
    setVoteAction: vi.fn(actions.setVoteAction),
    updateStatusAction: vi.fn(actions.updateStatusAction),
  };
});
vi.mock('@/components/blocks/FeedbackModal/actions', async (importOriginal) => {
  const actions =
    await importOriginal<
      typeof import('@/components/blocks/FeedbackModal/actions')
    >();
  return {
    ...actions,
    createFeedbackAction: vi.fn(actions.createFeedbackAction),
    updateFeedbackAction: vi.fn(actions.updateFeedbackAction),
  };
});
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

// 1つの test で全部の操作を順に行うため、並列実行の負荷で長くかかる。
vi.setConfig({ testTimeout: 60_000 });

const ACTIONS = {
  post: createFeedbackAction,
  edit: updateFeedbackAction,
  comment: createCommentAction,
  vote: setVoteAction,
  admin: updateStatusAction,
  authorDelete: deleteFeedbackAction,
  moderatorDelete: deleteFeedbackAsModeratorAction,
};
type ActionName = keyof typeof ACTIONS;
/** 引数の違うアクションを、応答の落とし方だけをまとめて扱う */
const actionOf = (name: ActionName) =>
  vi.mocked(ACTIONS[name] as (...args: unknown[]) => Promise<unknown>);

const LOST = new Error('network');
/** サーバーでの処理は済ませ、応答だけを `times` 回落とす */
const loseAnswers = (name: ActionName, times: number) => {
  const action = actionOf(name);
  const run = action.getMockImplementation();
  if (isNil(run)) throw new Error(`アクションがありません: ${name}`);
  for (let count = 0; count < times; count += 1) {
    action.mockImplementationOnce(async (...args) => {
      await run(...args);
      throw LOST;
    });
  }
};
/** サーバーに届かないまま、`times` 回失敗する */
const neverReach = (name: ActionName, times: number) => {
  for (let count = 0; count < times; count += 1) {
    actionOf(name).mockRejectedValueOnce(LOST);
  }
};
/** 1回の操作で送る回数（1回目と、裏の送り直し2回） */
const ATTEMPTS = 3;

const setUp = () => undefined;
const tearDown = () => {
  for (const action of Object.values(ACTIONS)) vi.mocked(action).mockReset();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
};
beforeEach(setUp);
afterEach(tearDown);
const forEachCase = createForEachCase({ setUp, tearDown });

type Options = NonNullable<Parameters<typeof setupFeedback>[0]>;
type User = Awaited<ReturnType<typeof setupFeedback>>['user'];

const open = (overrides: Parameters<typeof createPost>[2], options?: Options) =>
  setupFeedback({
    url: `/feedback/${createPost(1, '').feedbackId}?sort=newest`,
    posts: [createPost(1, '開いた声', overrides), createPost(2, '残る声')],
    withLayout: true,
    ...options,
  });
const mine = {
  userId: feedbackViewerId,
  user: { userId: feedbackViewerId, nickname: '閲覧者', image: null },
};

const region = (name: string) =>
  within(detailPane().getByRole('region', { name }));
/** 対応の状況で、いまの段階 */
const currentStep = () =>
  region('対応の状況')
    .getAllByRole('listitem')
    .find((item) => item.getAttribute('aria-current') === 'step');
const dialog = () => within(screen.getByRole('dialog'));
const confirmDialog = () => within(screen.getByRole('alertdialog'));
const comments = () =>
  region('コメント')
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('p')?.textContent);
const heading = () => detailPane().getByRole('heading', { level: 1 });
/** 一覧の投稿の題名。詳細の左に出す縮めた一覧では、ダイアログを開いている間も数える */
const titles = () =>
  window.location.pathname === '/feedback'
    ? cardTitles()
    : within(
        screen.getByRole('navigation', {
          name: 'フィードバック',
          hidden: true,
        }),
      )
        .getAllByRole('listitem', { hidden: true })
        .map((item) =>
          ['送る声', '開いた声', '残る声'].find((title) =>
            item.textContent.includes(title),
          ),
        );
const voteButton = () => {
  const header = heading().closest('header');
  if (isNil(header)) throw new Error('詳細の見出しがありません');
  return within(header).getByRole('button', { name: '投票する' });
};

type Operation = {
  name: ActionName;
  /** 結果が分からないときの文に入れる、できたかどうかを確かめたいこと */
  done: string;
  post?: Parameters<typeof createPost>[2];
  viewer?: Options['viewer'];
  /** 送る直前まで進める */
  prepare: (user: User) => Promise<void>;
  submit: () => HTMLElement;
  /** 1回で成功したときと同じ表示 */
  expectDone: () => Promise<void>;
  /** 結果が分からないときに残っている入力や、戻った表示 */
  expectKept: () => void;
};

const openDelete = async (user: User) => {
  await user.click(
    detailPane().getByRole('button', { name: 'このフィードバックを削除' }),
  );
  await screen.findByRole('alertdialog');
  await user.type(
    confirmDialog().getByRole('textbox', { name: /削除する/ }),
    '削除する',
  );
};
const expectDeleted = async () => {
  await waitFor(() => expect(window.location.pathname).toBe('/feedback'));
  await waitFor(() => expect(titles()).toEqual(['残る声']));
};
const deletion = {
  done: '投稿を削除できた',
  submit: () => confirmDialog().getByRole('button', { name: '削除する' }),
  expectDone: expectDeleted,
  expectKept: () =>
    expect(
      confirmDialog().getByRole('textbox', { name: /削除する/ }),
    ).toHaveValue('削除する'),
};

const post: Operation = {
  name: 'post',
  done: 'フィードバックを送れた',
  prepare: async (user) => {
    await user.click(
      screen.getByRole('button', { name: 'フィードバックを送る' }),
    );
    await screen.findByRole('dialog');
    await user.type(
      dialog().getByRole('textbox', { name: /タイトル/ }),
      '送る声',
    );
    await user.type(
      dialog().getByRole('textbox', { name: /詳細/ }),
      '送る声の本文',
    );
  },
  submit: () => dialog().getByRole('button', { name: /^送信/ }),
  expectDone: async () => {
    expect(
      await screen.findByText(
        'フィードバックを送信しました。ありがとうございます。',
      ),
    ).toBeVisible();
    await waitFor(() =>
      expect(titles()).toEqual(['送る声', '残る声', '開いた声']),
    );
  },
  expectKept: () =>
    expect(dialog().getByRole('textbox', { name: /タイトル/ })).toHaveValue(
      '送る声',
    ),
};
const comment: Operation = {
  name: 'comment',
  done: 'コメントを送れた',
  prepare: (user) =>
    user.type(
      region('コメント').getByRole('textbox', { name: 'コメント' }),
      '同じです',
    ),
  submit: () =>
    region('コメント').getByRole('button', { name: 'コメントする' }),
  expectDone: async () => {
    // 送信中は、まだ保存できていないコメントも並ぶ
    await waitFor(() => expect(comment.submit()).toBeEnabled());
    expect(comments()).toEqual(['同じです']);
    expect(
      region('コメント').getByRole('textbox', { name: 'コメント' }),
    ).toHaveValue('');
  },
  expectKept: () => {
    expect(comments()).toEqual([]);
    expect(
      region('コメント').getByRole('textbox', { name: 'コメント' }),
    ).toHaveValue('同じです');
  },
};
const status = (name: string) =>
  region('管理者設定').getByRole('radio', { name });
const OPERATIONS: Operation[] = [
  post,
  {
    name: 'edit',
    done: 'フィードバックを更新できた',
    post: mine,
    prepare: async (user) => {
      await user.click(
        detailPane().getByRole('button', { name: 'このフィードバックを編集' }),
      );
      await screen.findByRole('dialog');
      await user.type(
        dialog().getByRole('textbox', { name: /タイトル/ }),
        'を直す',
      );
    },
    submit: () => dialog().getByRole('button', { name: /^更新する/ }),
    expectDone: async () => {
      expect(
        await screen.findByText('フィードバックを更新しました。'),
      ).toBeVisible();
      await waitFor(() =>
        expect(heading()).toHaveTextContent('開いた声を直す'),
      );
    },
    expectKept: () =>
      expect(dialog().getByRole('textbox', { name: /タイトル/ })).toHaveValue(
        '開いた声を直す',
      ),
  },
  comment,
  {
    name: 'admin',
    done: '管理者設定を保存できた',
    viewer: MODERATOR,
    prepare: (user) => user.click(status('対応中')),
    submit: () => region('管理者設定').getByRole('button', { name: /^保存/ }),
    expectDone: async () => {
      expect(
        await region('管理者設定').findByText('保存しました'),
      ).toBeVisible();
      expect(status('対応中')).toBeChecked();
    },
    // 選んだ値は残し、詳細の状態の表示だけを戻す
    expectKept: () => {
      expect(status('対応中')).toBeChecked();
      expect(currentStep()).toHaveTextContent('新規');
    },
  },
  { ...deletion, name: 'authorDelete', post: mine, prepare: openDelete },
  {
    ...deletion,
    name: 'moderatorDelete',
    viewer: MODERATOR,
    prepare: async (user) => {
      await openDelete(user);
      await user.type(
        confirmDialog().getByRole('textbox', { name: /削除の理由/ }),
        '中傷のため',
      );
    },
  },
];

const findOperation = (name: ActionName) => {
  const operation = OPERATIONS.find((item) => item.name === name);
  if (isNil(operation)) throw new Error(`操作がありません: ${name}`);
  return operation;
};

const prepare = async (
  { post: overrides = {}, viewer, prepare: fill }: Operation,
  options: Options = {},
) => {
  const page = await open(overrides, {
    ...(isNil(viewer) ? {} : { viewer }),
    ...options,
  });
  await fill(page.user);
  return page;
};
const unconfirmed = (done: string) =>
  screen.findByText(`サーバーに接続できず、${done}か確認できませんでした`);

describe('応答が届かないとき', () => {
  it(
    '済んでいれば、裏で送り直して1回で成功したときと同じ表示にする',
    {
      meta: {
        criteria: [
          'feedback.error.answer-lost#post',
          'feedback.error.answer-lost#edit',
          'feedback.error.answer-lost#comment',
          'feedback.error.answer-lost#admin-save',
          'feedback.error.answer-lost#author-delete',
          'feedback.error.answer-lost#moderator-delete',
        ],
      },
    },
    async () => {
      await forEachCase(OPERATIONS, async (operation) => {
        const { user } = await prepare(operation);
        loseAnswers(operation.name, 1);

        await user.click(operation.submit());

        await operation.expectDone();
        await waitFor(() =>
          expect(actionOf(operation.name)).toHaveBeenCalledTimes(2),
        );
        expect(screen.queryByText(/できませんでした/)).toBeNull();
      });
    },
  );

  it(
    '送り直しても届かなければ、入力を残して結果が分からないことを伝え、もう一度実行できる',
    {
      meta: {
        criteria: [
          'feedback.error.no-answer#post',
          'feedback.error.no-answer#edit',
          'feedback.error.no-answer#comment',
          'feedback.error.no-answer#admin-save',
          'feedback.error.no-answer#author-delete',
          'feedback.error.no-answer#moderator-delete',
        ],
        commonEvidence: ['feedback-moderator-delete-submit-unconfirmed'],
      },
    },
    async () => {
      await forEachCase(OPERATIONS, async (operation) => {
        const { user } = await prepare(operation);
        neverReach(operation.name, ATTEMPTS);

        await user.click(operation.submit());

        expect(await unconfirmed(operation.done)).toBeVisible();
        expect(actionOf(operation.name)).toHaveBeenCalledTimes(ATTEMPTS);
        await waitFor(operation.expectKept);
        await waitFor(() =>
          expect(operation.submit()).not.toHaveAttribute(
            'aria-disabled',
            'true',
          ),
        );

        await user.click(operation.submit());
        await operation.expectDone();
      });
    },
  );

  it(
    '結果が分からないままの投稿やコメントを同じ内容でもう一度送っても、1件だけになる',
    {
      meta: {
        criteria: [
          'feedback.error.resend-single#post',
          'feedback.error.resend-single#comment',
        ],
      },
    },
    async () => {
      await forEachCase([post, comment], async (operation) => {
        const { user } = await prepare(operation);
        loseAnswers(operation.name, ATTEMPTS);

        await user.click(operation.submit());
        expect(await unconfirmed(operation.done)).toBeVisible();
        await waitFor(() =>
          expect(operation.submit()).not.toHaveAttribute('aria-disabled'),
        );
        await user.click(operation.submit());

        await operation.expectDone();
        expect(actionOf(operation.name)).toHaveBeenCalledTimes(ATTEMPTS + 1);
      });
    },
  );

  it('結果が分からないまま削除をもう一度実行しても、済んでいれば成功になる', async () => {
    const deletions = OPERATIONS.filter(({ name }) => name.endsWith('Delete'));
    await forEachCase(deletions, async (operation) => {
      const { user } = await prepare(operation);
      loseAnswers(operation.name, ATTEMPTS);

      await user.click(operation.submit());
      expect(await unconfirmed(operation.done)).toBeVisible();
      await waitFor(() =>
        expect(operation.submit()).not.toHaveAttribute('aria-disabled'),
      );
      await user.click(operation.submit());

      await operation.expectDone();
    });
  });
});

describe('済んだあとに、もう一度は受け付けられない状態になっていたとき', () => {
  it('送ったコメントで1時間の上限に達していても、送り直しを断らない', async () => {
    const createdAt = new Date().toISOString();
    const { user } = await open({
      comments: Array.from({ length: 19 }, (_, index) => ({
        commentId: `01KCMNT${String(index).padStart(19, '0')}`,
        feedbackId: createPost(1, '').feedbackId,
        content: `前のコメント${index}`,
        isOfficial: false,
        createdAt,
        updatedAt: createdAt,
        ...mine,
      })),
    });
    await comment.prepare(user);
    loseAnswers('comment', 1);

    await user.click(comment.submit());

    await waitFor(() => expect(createCommentAction).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(comments()).toHaveLength(20));
    expect(comments().at(-1)).toBe('同じです');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('編集を保存したあとに状態が変わっていても、送り直しを断らず、変わった状態を戻さない', async () => {
    await forEachCase(['PLANNED', 'TRIAGED'] as const, async (status) => {
      const edit = findOperation('edit');
      const { user } = await prepare(edit);
      const action = actionOf('edit');
      const run = action.getMockImplementation();
      action.mockImplementationOnce(async (...args) => {
        await run?.(...args);
        changePostStatus(status);
        throw LOST;
      });

      await user.click(edit.submit());

      await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(heading()).toHaveTextContent('開いた声を直す'),
      );
      expect(screen.queryByRole('alert')).toBeNull();
      expect(currentStep()).toHaveTextContent(
        status === 'PLANNED' ? '対応予定' : '検討中',
      );
    });
  });

  it('前の送信が済んでいないものは、送り直しでも断られたとおりに知らせる', async () => {
    const edit = findOperation('edit');
    const authorDelete = findOperation('authorDelete');
    await forEachCase([edit, authorDelete], async (operation) => {
      const { user } = await prepare(operation);
      actionOf(operation.name).mockImplementationOnce(async () => {
        changePostStatus('PLANNED');
        throw LOST;
      });

      await user.click(operation.submit());

      expect(await screen.findByRole('alert')).toHaveTextContent(/のみ/);
      expect(actionOf(operation.name)).toHaveBeenCalledTimes(2);
    });
  });
});

it('ほかの行と ID が重なったら、画面に出さずに ID を振り直して送る', async () => {
  await forEachCase([post, comment], async (operation) => {
    const { user } = await prepare(operation);
    actionOf(operation.name).mockResolvedValueOnce(
      err({ message: '重なり', isIdTaken: true }),
    );

    await user.click(operation.submit());

    await operation.expectDone();
    const ids = actionOf(operation.name).mock.calls.map((args) => args[2]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(screen.queryByText('重なり')).toBeNull();
  });
});

describe('投票の応答が届かないとき', () => {
  it(
    '済んでいれば、送り直しても裏返らず、押したあとの票数と選択を続ける',
    { meta: { criteria: ['feedback.vote.error.answer-lost'] } },
    async () => {
      await forEachCase([false, true], async (hasVoted) => {
        const { user, reload } = await open({ hasVoted, voteCount: 3 });
        const after = hasVoted ? '2' : '4';
        loseAnswers('vote', 1);

        await user.click(voteButton());

        await waitFor(() => expect(setVoteAction).toHaveBeenCalledTimes(2));
        await waitFor(() =>
          expect(voteButton()).not.toHaveAttribute('aria-disabled', 'true'),
        );
        expect(voteButton()).toHaveTextContent(after);
        await reload();
        expect(voteButton()).toHaveTextContent(after);
        expect(voteButton()).toHaveAttribute('aria-pressed', `${!hasVoted}`);
        expect(screen.queryByText(/できませんでした/)).toBeNull();
      });
    },
  );

  it(
    '送り直しても届かなければ、押す前に戻して結果が分からないことを伝え、もう一度押せる',
    { meta: { criteria: ['feedback.vote.error.no-answer'] } },
    async () => {
      const { user } = await open({ voteCount: 3 });
      neverReach('vote', ATTEMPTS);

      await user.click(voteButton());

      expect(await unconfirmed('投票できた')).toBeVisible();
      await waitFor(() => expect(voteButton()).toHaveTextContent('3'));
      expect(voteButton()).toHaveAttribute('aria-pressed', 'false');

      await user.click(voteButton());
      await waitFor(() => expect(voteButton()).toHaveTextContent('4'));
      await waitFor(() =>
        expect(setVoteAction).toHaveBeenCalledTimes(ATTEMPTS + 1),
      );
    },
  );
});
