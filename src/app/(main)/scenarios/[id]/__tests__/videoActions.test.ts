import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createVideoAction, deleteVideoAction } from '../actions';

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
  videoLinkId: '01K00000000000000000000002',
};
const INPUT = {
  videoUrl: 'https://youtu.be/jNQXAC9IVRw',
  title: '振り返り雑談',
  sessionId: '01K00000000000000000000003',
  spoiler: false,
};
const SAVE_FAILED =
  '動画を登録できませんでした。時間をおいてもう一度お試しください。';

/** DB が決まった応答だけを返すようにつなぐ。届いたリクエストを返す。 */
const connect = (body: unknown = { message: CAUSE }, status = 500) => {
  const requests: string[] = [];
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://db.test', 'key', {
      global: {
        fetch: async (input, init) => {
          const { pathname } = new URL(String(input));
          requests.push(`${init?.method} ${pathname.replace('/rest/v1', '')}`);
          return Response.json(body, { status });
        },
      },
    }),
  );
  return requests;
};

const ACTIONS = [
  {
    run: () => createVideoAction(TARGET, INPUT),
    request: 'POST /video_links',
    message: SAVE_FAILED,
    log: `動画を登録できませんでした: Error: ${CAUSE}`,
  },
  {
    run: () => deleteVideoAction(TARGET),
    request: 'DELETE /video_links',
    message: '動画を削除できませんでした',
    log: `動画を削除できませんでした（videoLinkId: ${TARGET.videoLinkId}）: Error: ${CAUSE}`,
  },
];

describe('プレイ動画を保存できないとき', () => {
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
          'video-create-action-viewer',
          'video-delete-action-viewer',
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

  it('ULID の形でない ID の登録は、DB に書き込まずに失敗を返す', async () => {
    const requests = connect();
    expect(
      await createVideoAction({ ...TARGET, videoLinkId: 'video-1' }, INPUT),
    ).toEqual(err({ message: SAVE_FAILED }));
    expect(requests).toEqual([]);
  });

  // Error を返すと、本番では文言が画面に届かない
  it(
    '保存に失敗したら成功にせず、DB の文言を含まない決まった文言だけを返して、原因をログに残す',
    {
      meta: {
        commonEvidence: [
          'video-create-action-failure',
          'video-delete-action-failure',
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

  it('登録済みの動画は、URL の欄の理由として返し、障害としてログに残さない', async () => {
    connect({ code: '23505', message: 'duplicate key value' }, 409);
    expect(await createVideoAction(TARGET, INPUT)).toStrictEqual(
      err({ message: 'この動画は既に登録されています', field: 'videoUrl' }),
    );
    expect(logError).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('消えていた動画の削除は、失敗を返したうえで一覧を読み直させる', async () => {
    connect([], 200);
    expect(await deleteVideoAction(TARGET)).toStrictEqual(
      err({ message: '動画を削除できませんでした' }),
    );
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(
      `/scenarios/${TARGET.scenarioId}`,
    );
  });
});
