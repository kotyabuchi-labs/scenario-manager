import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { confirmSave } from './confirmSave';

import { err, ok, type Result } from '@/types/result';

import type { SaveFailure } from './saveFailureMessage';

// 待つ時間そのものを確かめるので、テスト全体で 0 にしている差し替えを外す
vi.unmock('@/lib/resendTiming');

type Answer = Result<void, SaveFailure>;
type Send = (isResend: boolean) => Promise<Answer>;

const SAVED: Answer = ok(undefined);
const FAILED: Answer = err({ message: '保存できませんでした' });
const disconnected = () => Promise.reject(new TypeError('network error'));
/** 応答も切断もない */
const silent = () => new Promise<never>(() => undefined);

describe('confirmSave', () => {
  const unconfirmedKey: { current: string | null } = { current: null };
  const save = (send: Send, key = '投稿') =>
    confirmSave(unconfirmedKey, key, send);

  beforeEach(() => {
    vi.useFakeTimers();
    unconfirmedKey.current = null;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('応答が届けば、成功でも失敗でも、送り直さずにそのまま返す', async () => {
    for (const answer of [SAVED, FAILED]) {
      const send = vi.fn<Send>(async () => answer);
      expect(await save(send)).toBe(answer);
      expect(send).toHaveBeenCalledExactlyOnceWith(false);
      expect(unconfirmedKey.current).toBeNull();
    }
  });

  it('1回目の応答が遅いだけなら、待ち続けて送り直さない', async () => {
    const first = Promise.withResolvers<Answer>();
    const send = vi.fn<Send>(() => first.promise);
    const result = save(send);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledOnce();
    first.resolve(SAVED);
    expect(await result).toBe(SAVED);
  });

  it('応答が途切れたら、1秒後と、さらに3秒後に、送り直しと伝えて送る', async () => {
    const send = vi
      .fn<Send>()
      .mockImplementationOnce(disconnected)
      .mockImplementationOnce(disconnected)
      .mockResolvedValue(SAVED);
    const result = save(send);
    await vi.advanceTimersByTimeAsync(999);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBe(SAVED);
    expect(send.mock.calls).toEqual([[false], [true], [true]]);
    expect(unconfirmedKey.current).toBeNull();
  });

  it('送り直しても応答が無ければ null を返し、次の同じ操作は、成功するまで送り直しと伝える', async () => {
    const lost = vi.fn<Send>(disconnected);
    const result = save(lost);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await result).toBeNull();
    expect(lost).toHaveBeenCalledTimes(3);

    for (const answer of [FAILED, SAVED]) {
      const again = vi.fn<Send>(async () => answer);
      await save(again);
      expect(again).toHaveBeenCalledExactlyOnceWith(true);
    }
    const next = vi.fn<Send>(async () => SAVED);
    await save(next);
    expect(next).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('結果の分からない操作とは別の操作は、送り直しとして扱わない', async () => {
    const result = save(vi.fn<Send>(disconnected), '削除');
    await vi.advanceTimersByTimeAsync(4_000);
    await result;
    const other = vi.fn<Send>(async () => SAVED);
    await save(other, '投稿');
    expect(other).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('送り直しが途切れもせず止まったら、途切れてから10秒で諦め、そのあとは送らない', async () => {
    const send = vi
      .fn<Send>()
      .mockImplementationOnce(disconnected)
      .mockImplementation(silent);
    const settled = vi.fn();
    const result = save(send).then(settled);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    await result;
    expect(settled).toHaveBeenCalledExactlyOnceWith(null);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
