import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { removeFollowerAction, setFollowAction } from '../actions';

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
      logError(text.join('*'), ...values),
  }),
}));

const CAUSE = 'connection to 10.0.0.5 failed';

/** DB が常に失敗を返すようにつなぐ。届いたリクエストを返す。 */
const connect = () => {
  const requests: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input, init) => {
          const { pathname, search } = new URL(String(input));
          requests.push(
            `${init?.method} ${pathname.replace('/rest/v1', '')}${search}`,
          );
          return Response.json({ message: CAUSE }, { status: 500 });
        },
      },
    }),
  );
  return requests;
};

const ACTIONS = [
  {
    run: () => setFollowAction('organizer', true),
    request: 'POST /user_follows',
    message: 'フォローを変更できませんでした',
    log: ['フォローできませんでした（followeeId: *）: *', 'organizer'],
  },
  {
    run: () => setFollowAction('organizer', false),
    request:
      'DELETE /user_follows?follower_id=eq.viewer&followee_id=eq.organizer',
    message: 'フォローを変更できませんでした',
    log: [
      'フォローを消せませんでした（followerId: *、followeeId: *）: *',
      'viewer',
      'organizer',
    ],
  },
  {
    run: () => removeFollowerAction('fan'),
    request: 'DELETE /user_follows?follower_id=eq.fan&followee_id=eq.viewer',
    message: 'フォロワーを外せませんでした',
    log: [
      'フォローを消せませんでした（followerId: *、followeeId: *）: *',
      'fan',
      'viewer',
    ],
  },
];

describe('フォローを保存できないとき', () => {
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
          'follow-set-action-viewer',
          'follow-remove-action-viewer',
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

  // Error を返すと、本番では文言が画面に届かない
  it(
    '保存に失敗したら成功にせず、DB の文言を含まない決まった文言だけを返して、原因をログに残す',
    {
      meta: {
        commonEvidence: [
          'follow-set-action-failure',
          'follow-remove-action-failure',
        ],
      },
    },
    async () => {
      for (const { run, request, message, log } of ACTIONS) {
        logError.mockClear();
        const requests = connect();
        expect(await run()).toStrictEqual(err({ message }));
        expect(requests).toEqual([request]);
        expect(logError).toHaveBeenCalledExactlyOnceWith(
          ...log,
          expect.objectContaining({ message: CAUSE }),
        );
      }
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );
});
