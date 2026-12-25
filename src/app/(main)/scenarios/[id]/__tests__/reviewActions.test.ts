import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createReviewAction,
  deleteReviewAction,
  updateReviewAction,
} from '../actions';

import { getCurrentUserId } from '@/lib/currentUser';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const CAUSE = 'connection to 10.0.0.5 failed';
const TARGET = {
  scenarioId: '01K00000000000000000000001',
  userReviewId: '01K00000000000000000000002',
};

/** DB が常に失敗を返すようにつなぐ。届いたリクエストを返す。 */
const connect = () => {
  const requests: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input, init) => {
          const { pathname } = new URL(String(input));
          requests.push(`${init?.method} ${pathname.replace('/rest/v1', '')}`);
          return Response.json({ message: CAUSE }, { status: 500 });
        },
      },
    }),
  );
  return requests;
};

const SAVE_FAILED =
  'レビューを保存できませんでした。時間をおいてもう一度お試しください。';
const ACTIONS = [
  {
    run: () => createReviewAction(TARGET, { rating: 3 }, true),
    request: 'POST /rpc/create_review',
    message: SAVE_FAILED,
    log: `レビューを投稿できませんでした: Error: ${CAUSE}`,
  },
  {
    run: () => updateReviewAction(TARGET, { rating: 3 }),
    request: 'PATCH /user_reviews',
    message: SAVE_FAILED,
    log: `レビューを編集できませんでした（userReviewId: ${TARGET.userReviewId}）: Error: ${CAUSE}`,
  },
  {
    run: () => deleteReviewAction(TARGET),
    request: 'DELETE /user_reviews',
    message: 'レビューを削除できませんでした',
    log: `レビューを削除できませんでした（userReviewId: ${TARGET.userReviewId}）: Error: ${CAUSE}`,
  },
];

describe('レビューを保存できないとき', () => {
  beforeEach(() => {
    logError.mockClear();
    vi.mocked(revalidatePath).mockClear();
    vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
  });

  it(
    '利用者を確認できない理由をそのまま返し、DB に書き込まない',
    {
      meta: {
        commonEvidence: [
          'review-create-action-viewer',
          'review-update-action-viewer',
          'review-delete-action-viewer',
        ],
      },
    },
    async () => {
      const requests = connect();
      for (const reason of [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const) {
        const viewer = err({ reason, message: `理由 ${reason}` });
        vi.mocked(getCurrentUserId).mockResolvedValue(viewer);
        for (const { run } of ACTIONS) expect(await run()).toEqual(viewer);
      }
      expect(requests).toEqual([]);
    },
  );

  it('ULID の形でない ID の投稿は、DB に書き込まずに失敗を返す', async () => {
    const requests = connect();
    expect(
      await createReviewAction(
        { ...TARGET, userReviewId: 'review-1' },
        { rating: 3 },
        false,
      ),
    ).toEqual(err({ message: SAVE_FAILED }));
    expect(requests).toEqual([]);
  });

  // Error を返すと、本番では文言が画面に届かない
  it(
    '保存に失敗したら成功にせず、DB の文言を含まない決まった文言だけを返して、原因をログに残す',
    {
      meta: {
        commonEvidence: [
          'review-create-action-failure',
          'review-update-action-failure',
          'review-delete-action-failure',
          'create-review-rpc-failure',
        ],
      },
    },
    async () => {
      for (const { run, request, message, log } of ACTIONS) {
        logError.mockClear();
        const requests = connect();
        expect(await run()).toStrictEqual(err({ message }));
        expect(requests).toEqual([request]);
        expect(logError).toHaveBeenCalledExactlyOnceWith(log);
      }
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );
});
