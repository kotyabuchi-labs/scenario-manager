import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteFeedbackAsModeratorAction } from '../actions';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { getCurrentViewer } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { deleteFeedbackImages } from '@/lib/storage/feedbackImages';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn<typeof fetch>() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({
  getCurrentViewer: vi.fn(),
  getCurrentUserId: vi.fn(),
}));
vi.mock('@/lib/storage/feedbackImages', () => ({
  deleteFeedbackImages: vi.fn(),
}));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await vi.importActual<
    typeof import('@supabase/supabase-js')
  >('@supabase/supabase-js');
  return {
    createDbClient: async () =>
      createClient<Database>('http://localhost:9999', 'test-key', {
        global: { fetch: fetchMock },
        auth: { persistSession: false, autoRefreshToken: false },
      }),
  };
});

const FEEDBACK_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const FAILED = err({
  message: '投稿を削除できませんでした。時間をおいて再度お試しください',
});
const forEachCase = createForEachCase({
  setUp: () => vi.clearAllMocks(),
  tearDown: () => undefined,
});
const remove = () => deleteFeedbackAsModeratorAction(FEEDBACK_ID, '中傷のため');

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentViewer).mockResolvedValue(
    ok({ userId: 'moderator', role: 'MODERATOR' }),
  );
  vi.mocked(deleteFeedbackImages).mockResolvedValue(ok(undefined));
});

describe('deleteFeedbackAsModeratorAction', () => {
  it(
    '利用者を確認できなければ、未ログイン・未登録・障害の理由をそのまま返し、何も消さない',
    { meta: { commonEvidence: ['feedback-moderator-delete-viewer'] } },
    async () => {
      const reasons = [
        'unauthenticated',
        'unregistered',
        'unavailable',
      ] as const;
      await forEachCase(reasons, async (reason) => {
        const failure = err({ reason, message: `${reason}の文言` });
        vi.mocked(getCurrentViewer).mockResolvedValueOnce(failure);

        expect(await remove()).toEqual(failure);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(deleteFeedbackImages).not.toHaveBeenCalled();
      });
    },
  );

  it(
    '投稿を読めなければ、画像も投稿も消さず、決まった文言を返してログに残す',
    { meta: { commonEvidence: ['feedback-moderator-delete-read-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'feedback']), 'error');
      fetchMock.mockResolvedValueOnce(
        Response.json({ message: '読み取りの障害' }, { status: 400 }),
      );

      expect(await remove()).toEqual(FAILED);
      expect(fetchMock).toHaveBeenCalledOnce();
      expect(deleteFeedbackImages).not.toHaveBeenCalled();
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        FEEDBACK_ID,
        new Error('読み取りの障害'),
      );
    },
  );

  it(
    '削除を DB に頼めなければ、内部のエラー文を返さず、投稿の ID と原因をログに残す',
    { meta: { commonEvidence: ['feedback-moderator-delete-rpc-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'feedback']), 'error');
      fetchMock
        .mockResolvedValueOnce(Response.json([{ screenshot_url: null }]))
        .mockRejectedValueOnce(new Error('接続の切断'));

      expect(await remove()).toEqual(FAILED);
      expect(revalidatePath).not.toHaveBeenCalled();
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        FEEDBACK_ID,
        expect.objectContaining({
          message: expect.stringContaining('接続の切断'),
        }),
      );
    },
  );

  it(
    'DB の関数が削除を拒めば、そのエラー文を返さず、投稿の ID と原因をログに残す',
    { meta: { commonEvidence: ['feedback-moderator-delete-rpc-rejected'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'feedback']), 'error');
      fetchMock
        .mockResolvedValueOnce(Response.json([{ screenshot_url: null }]))
        .mockResolvedValueOnce(
          Response.json(
            { code: 'P0002', message: '関数が拒んだ理由' },
            { status: 400 },
          ),
        );

      expect(await remove()).toEqual(FAILED);
      const [url, request] = fetchMock.mock.calls[1] ?? [];
      expect(new URL(String(url)).pathname).toBe(
        '/rest/v1/rpc/delete_feedback_as_moderator',
      );
      expect(JSON.parse(String(request?.body))).toEqual({
        p_feedback_id: FEEDBACK_ID,
        p_reason: '中傷のため',
      });
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        FEEDBACK_ID,
        new Error('関数が拒んだ理由'),
      );
    },
  );
});
