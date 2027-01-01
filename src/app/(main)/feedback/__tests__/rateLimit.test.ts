import { ulid } from 'ulid';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exampleFeedback, feedbackViewerId } from '../__mocks__/feedbackMocks';
import { createCommentAction } from '../actions';

import {
  isCountRequest,
  seedFeedbackDb,
  supabaseServer,
} from '@/__tests__/helpers/feedbackDb';
import {
  createFeedbackAction,
  updateFeedbackAction,
} from '@/components/blocks/FeedbackModal/actions';
import { FeedbackCategories } from '@/db/enum';
import { err } from '@/types/result';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock(
  '@/lib/supabase/server',
  async () => (await import('@/__tests__/helpers/feedbackDb')).supabaseServer,
);

const MEMBER = {
  userId: feedbackViewerId,
  role: 'MEMBER' as const,
  nickname: '閲覧者',
};
const MODERATOR = { ...MEMBER, role: 'MODERATOR' as const };
const OTHER_USER_ID = '01KF0THER00000000000000001';
/** コメントを付ける、ほかの利用者の投稿 */
const TARGET = {
  ...exampleFeedback,
  userId: OTHER_USER_ID,
  hasVoted: false,
  comments: [],
};

const seed = (options: Partial<Parameters<typeof seedFeedbackDb>[0]> = {}) =>
  seedFeedbackDb({ posts: [TARGET], viewer: MEMBER, ...options });

const post = (title: string) => {
  const formData = new FormData();
  formData.set('category', FeedbackCategories.BUG.value);
  formData.set('title', title);
  formData.set('description', '本文');
  return createFeedbackAction(formData, null, ulid());
};
const comment = (content: string) =>
  createCommentAction(TARGET.feedbackId, content, ulid());

/** 件数の分だけ順に送り、すべて受け付けられることを確かめる */
const sendAll = async (
  send: (text: string) => Promise<{ success: boolean }>,
  count: number,
) => {
  for (let index = 1; index <= count; index += 1) {
    expect(await send(`${index}件目`)).toMatchObject({ success: true });
  }
};

/** 自分が書いた、保存済みの行の数 */
const countMine = async (table: 'feedbacks' | 'feedback_comments') => {
  const client = await supabaseServer.createDbClient();
  const { data } = await client
    .from(table)
    .select('user_id')
    .eq('user_id', MEMBER.userId);
  return data?.length;
};

const POST_LIMIT = err({
  message: 'フィードバックを送れるのは1日10件までです。明日また送れます。',
});
const COMMENT_LIMIT = err({
  message:
    'コメントを送れるのは1時間に20件までです。1時間たつと、また送れます。',
});

describe('投稿とコメントの回数の制限と、DB が断ったときの理由', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it(
    '投稿は日本時間の同じ日に10件までで、0時を過ぎるとまた送れる',
    { meta: { criteria: ['feedback.limit.post-daily'] } },
    async () => {
      seed();
      vi.setSystemTime('2026-12-24T00:00:00+09:00');
      await sendAll(post, 1);
      vi.setSystemTime('2026-12-24T23:50:00+09:00');
      await sendAll(post, 9);

      vi.setSystemTime('2026-12-24T23:59:59+09:00');
      expect(await post('11件目')).toEqual(POST_LIMIT);
      expect(await countMine('feedbacks')).toBe(10);

      vi.setSystemTime('2026-12-25T00:00:00+09:00');
      await sendAll(post, 10);
      expect(await post('翌日の11件目')).toEqual(POST_LIMIT);
      expect(await countMine('feedbacks')).toBe(20);
    },
  );

  it(
    'コメントは直近1時間に20件までで、古いものから外れるとまた書ける',
    { meta: { criteria: ['feedback.limit.comment-hourly'] } },
    async () => {
      seed();
      vi.setSystemTime('2026-12-24T12:00:00+09:00');
      await sendAll(comment, 1);
      vi.setSystemTime('2026-12-24T12:30:00+09:00');
      await sendAll(comment, 19);

      vi.setSystemTime('2026-12-24T12:59:59+09:00');
      expect(await comment('21件目')).toEqual(COMMENT_LIMIT);
      expect(await countMine('feedback_comments')).toBe(20);

      vi.setSystemTime('2026-12-24T13:00:01+09:00');
      await sendAll(comment, 1);
      expect(await comment('次の21件目')).toEqual(COMMENT_LIMIT);
    },
  );

  it('ほかの利用者の投稿は数えない', async () => {
    vi.setSystemTime('2026-12-24T12:00:00+09:00');
    seed({
      posts: Array.from({ length: 10 }, (_, index) => ({
        ...TARGET,
        feedbackId: `${TARGET.feedbackId.slice(0, -2)}${10 + index}`,
        createdAt: new Date().toISOString(),
      })),
    });

    await sendAll(post, 1);
  });

  it(
    '運営は、投稿もコメントも上限を超えて送れる',
    { meta: { criteria: ['feedback.limit.moderator-exempt'] } },
    async () => {
      seed({ viewer: MODERATOR });
      vi.setSystemTime('2026-12-24T12:00:00+09:00');

      await sendAll(post, 11);
      await sendAll(comment, 21);
      expect(await countMine('feedbacks')).toBe(11);
      expect(await countMine('feedback_comments')).toBe(21);
    },
  );

  it(
    '件数を確かめられないときは、投稿もコメントも受け付けない',
    { meta: { criteria: ['feedback.limit.fail-closed'] } },
    async () => {
      const failures = [
        () => new Response(null, { status: 500 }),
        // 要求は成功しても、件数が返らない
        () => new Response(null, { status: 200 }),
      ];
      for (const fail of failures) {
        seed({
          respond: (request) => (isCountRequest(request) ? fail() : undefined),
        });

        expect(await post('数えられない投稿')).toEqual(
          err({
            message: 'フィードバックを送れませんでした',
          }),
        );
        expect(await comment('数えられないコメント')).toEqual(
          err({
            message: 'コメントを送れませんでした',
          }),
        );
        expect(await countMine('feedbacks')).toBe(0);
        expect(await countMine('feedback_comments')).toBe(0);
      }
    },
  );

  it('件数を数えたあとに上限に達して DB が断ったときも、上限の文言を返す', async () => {
    seed({
      respond: ({ method, url }) =>
        method === 'POST' &&
        /\/(rpc\/create_feedback|feedback_comments)(\?|$)/.test(url)
          ? Response.json(
              { code: 'PT429', message: '上限', details: null, hint: null },
              { status: 429 },
            )
          : undefined,
    });

    expect(await post('同時に送った投稿')).toEqual(POST_LIMIT);
    expect(await comment('同時に送ったコメント')).toEqual(COMMENT_LIMIT);
  });

  it('編集できる状態を確かめたあとに状態が変わって DB が断ったときも、編集できない理由を返す', async () => {
    seed({
      posts: [{ ...TARGET, userId: MEMBER.userId, status: 'NEW' }],
      respond: ({ method }) =>
        method === 'PATCH'
          ? Response.json(
              { code: '42501', message: '拒否', details: null, hint: null },
              { status: 403 },
            )
          : undefined,
    });

    expect(
      await updateFeedbackAction(
        TARGET.feedbackId,
        {
          category: FeedbackCategories.BUG.value,
          title: '書き直した題名',
          description: '書き直した詳細',
        },
        false,
      ),
    ).toEqual(
      err({ message: '受付中または検討中のフィードバックのみ編集できます' }),
    );
  });
});
