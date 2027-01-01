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

type DbResponse = { body: unknown; status: number };

/** DB が決まった応答を順に返すようにつなぐ（無ければ失敗を返す）。届いたリクエストを返す。 */
const connect = (...responses: DbResponse[]) => {
  const requests: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input, init) => {
          const { pathname } = new URL(String(input));
          requests.push(`${init?.method} ${pathname.replace('/rest/v1', '')}`);
          const { body, status } = responses[requests.length - 1] ?? {
            body: { message: CAUSE },
            status: 500,
          };
          return Response.json(body, { status });
        },
      },
    }),
  );
  return requests;
};

const SAVE_FAILED = 'レビューを保存できませんでした';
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
    run: () => deleteReviewAction(TARGET, false),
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

describe('レビューの投稿が一意制約に反したとき', () => {
  /** 一意制約に反して断られた応答 */
  const violates = (constraint: string) => ({
    body: {
      code: '23505',
      message: `duplicate key value violates unique constraint "${constraint}"`,
    },
    status: 409,
  });
  const ID_TAKEN = violates('user_reviews_pkey');
  const POSTED = violates('user_reviews_scenario_id_user_id_unique');
  const OWN_ROW = {
    body: [{ user_review_id: TARGET.userReviewId }],
    status: 200,
  };
  const NO_ROW = { body: [], status: 200 };
  const post = (isPlayedMarked = false) =>
    createReviewAction(TARGET, { rating: 3 }, isPlayedMarked);

  beforeEach(() => {
    vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
    logError.mockClear();
    vi.mocked(revalidatePath).mockClear();
  });

  it('断られた相手が、同じ ID で本人が投稿した行なら、送った内容に合わせて成功を返す', async () => {
    for (const refusal of [ID_TAKEN, POSTED]) {
      const requests = connect(refusal, OWN_ROW);
      expect(await post()).toStrictEqual(ok(undefined));
      expect(requests).toEqual([
        'POST /rpc/create_review',
        'PATCH /user_reviews',
      ]);
    }
  });

  it('送り直しで「プレイ済みにして投稿」を選んでいたら、プレイ済みも保存する', async () => {
    const requests = connect(ID_TAKEN, OWN_ROW, {
      body: [{ scenario_id: TARGET.scenarioId }],
      status: 201,
    });
    expect(await post(true)).toStrictEqual(ok(undefined));
    expect(requests.at(-1)).toBe('POST /user_scenario_preferences');
  });

  it('同じ ID の本人の行が無ければ、投稿済みと、ID の重なりを、断られた制約で分けて返す', async () => {
    connect(POSTED, NO_ROW);
    expect(await post()).toStrictEqual(
      err({ message: 'このシナリオのレビューは投稿済みです' }),
    );
    expect(logError).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(
      `/scenarios/${TARGET.scenarioId}`,
    );
    connect(ID_TAKEN, NO_ROW);
    expect(await post()).toStrictEqual(
      err({ message: SAVE_FAILED, isIdTaken: true }),
    );
  });

  it('知らない制約に反したときと、断られた相手を確かめられないときは、決まった文言の失敗にする', async () => {
    connect(violates('user_reviews_unknown_key'));
    expect(await post()).toStrictEqual(err({ message: SAVE_FAILED }));
    connect(ID_TAKEN);
    expect(await post()).toStrictEqual(err({ message: SAVE_FAILED }));
  });
});

describe('レビューの削除を送り直したとき', () => {
  it('もう無ければ成功にし、1回目なら失敗にする', async () => {
    vi.mocked(getCurrentUserId).mockResolvedValue(ok('viewer'));
    connect({ body: [], status: 200 });
    expect(await deleteReviewAction(TARGET, true)).toStrictEqual(ok(undefined));
    connect({ body: [], status: 200 });
    vi.mocked(revalidatePath).mockClear();
    expect(await deleteReviewAction(TARGET, false)).toStrictEqual(
      err({ message: 'レビューを削除できませんでした' }),
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      `/scenarios/${TARGET.scenarioId}`,
    );
  });
});
