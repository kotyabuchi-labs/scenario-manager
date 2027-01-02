import { beforeEach, describe, expect, it, vi } from 'vitest';

import { app } from '../app';

import { getScenarioDetail } from '@/app/(main)/scenarios/[id]/adapter';
import { getAllSystems, getAllTags } from '@/app/(main)/scenarios/adapter';
import { getCurrentViewer } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock('@/app/(main)/scenarios/adapter');
vi.mock('@/app/(main)/scenarios/[id]/adapter');
vi.mock('@/lib/currentUser', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/currentUser')>()),
  getCurrentViewer: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({
    error: (text: readonly string[], ...values: unknown[]) =>
      logError(String.raw({ raw: text }, ...values)),
  }),
}));

const CAUSE = 'connection to 10.0.0.5 failed';
const DB_FAILURE = err(new Error(CAUSE));
const DETAIL = '/api/scenarios/01K00000000000000000000001';

const read = async (path: string) => {
  const response = await app.request(path);
  return { status: response.status, body: await response.text() };
};
const success = (data: unknown) => ({
  status: 200,
  body: JSON.stringify(ok(data)),
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getCurrentViewer).mockResolvedValue(
    err({ reason: 'unauthenticated', message: '' }),
  );
  vi.mocked(getAllSystems).mockResolvedValue(ok([]));
  vi.mocked(getAllTags).mockResolvedValue(ok([]));
});

describe('シナリオの詳細を読む API', () => {
  it(
    '見つからないシナリオは、失敗と分けて「無い」と返す',
    { meta: { commonEvidence: ['scenario-detail-api-missing'] } },
    async () => {
      vi.mocked(getScenarioDetail).mockResolvedValue(ok(null));
      for (const path of [DETAIL, '/api/scenarios/unknown'])
        expect(await read(path)).toEqual(success(null));
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it(
    'シナリオを読めないときは、「無い」とせずに 500 を返し、原因はログにだけ残す',
    { meta: { commonEvidence: ['scenario-detail-api-read-failure'] } },
    async () => {
      vi.mocked(getScenarioDetail).mockResolvedValue(DB_FAILURE);
      const { status, body } = await read(DETAIL);
      expect(status).toBe(500);
      expect(body).not.toContain(CAUSE);
      expect(logError.mock.calls.flat().join()).toContain(CAUSE);
    },
  );

  it(
    '利用者を確かめられないときは、未ログインとして返さず、シナリオも読まない',
    { meta: { commonEvidence: ['scenario-detail-api-viewer-unavailable'] } },
    async () => {
      vi.mocked(getCurrentViewer).mockResolvedValue(
        err({ reason: 'unavailable', message: '利用者を確認できませんでした' }),
      );
      expect((await read(DETAIL)).status).toBe(500);
      expect(getScenarioDetail).not.toHaveBeenCalled();
      expect(logError).toHaveBeenCalled();
    },
  );
});

describe('絞り込みに使うシステムとタグを読む API', () => {
  it(
    'どちらかを読めないときは、0件とせずに「読めない」と返し、原因はログにだけ残す',
    { meta: { commonEvidence: ['scenario-masters-api-read-failure'] } },
    async () => {
      for (const load of [getAllSystems, getAllTags]) {
        logError.mockClear();
        vi.mocked(load).mockResolvedValueOnce(DB_FAILURE);
        expect(await read('/api/scenarios/masters')).toEqual(success(null));
        expect(logError.mock.calls.flat().join()).toContain(CAUSE);
      }
      expect(await read('/api/scenarios/masters')).toEqual(
        success({ systems: [], tags: [] }),
      );
    },
  );

  it(
    '処理の中で投げられた例外は、500 で返す',
    { meta: { commonEvidence: ['scenario-masters-api-exception'] } },
    async () => {
      vi.mocked(getAllTags).mockRejectedValue(new Error(CAUSE));
      const { status, body } = await read('/api/scenarios/masters');
      expect(status).toBe(500);
      expect(body).not.toContain(CAUSE);
    },
  );
});
