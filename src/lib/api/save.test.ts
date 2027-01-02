import { describe, expect, it, vi } from 'vitest';

import { readResult } from './readResult';
import { save } from './save';

import { err, ok } from '@/types/result';

import type { useRouter } from 'next/navigation';
import type { Result } from '@/types/result';

const respond = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status })) as never as Parameters<
    typeof save<Result<string, { message: string }>>
  >[0];
const createRouter = (): ReturnType<typeof useRouter> => ({
  bfcacheId: '',
  refresh: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
});

describe('保存を送る', () => {
  it('保存できたら、指定した相手を取り直す', async () => {
    const router = createRouter();
    expect(await save(respond(ok('a')), { refetch: router })).toEqual(ok('a'));
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it('保存できなければ、失敗を返し、取り直さない', async () => {
    const router = createRouter();
    const failure = err({ message: '失敗しました' });
    expect(await save(respond(failure, 422), { refetch: router })).toEqual(
      failure,
    );
    expect(router.refresh).not.toHaveBeenCalled();
  });
});

describe('応答を読む', () => {
  it.each([
    ['サーバーの障害', { error: '要求を処理できませんでした' }, 500],
    ['回数の制限', null, 429],
  ])('結果の形でない応答（%s）は、成功にも失敗にもせず例外にする', async (_case, body, status) => {
    await expect(readResult(respond(body, status))).rejects.toThrow(
      String(status),
    );
  });
});
