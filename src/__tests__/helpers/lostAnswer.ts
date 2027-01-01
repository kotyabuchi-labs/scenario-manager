import { vi } from 'vitest';

type Action<Args extends unknown[], Answer> = (
  ...args: Args
) => Promise<Answer>;

/** 1回の操作で送る回数（1回目と、裏の送り直し2回） */
export const ATTEMPTS = 3;
/** 応答が途切れたときの失敗 */
export const LOST = new Error('Failed to fetch');

/** サーバーに届かないまま、`times` 回失敗する */
export const neverReach = <Args extends unknown[], Answer>(
  action: Action<Args, Answer>,
  times = ATTEMPTS,
) => {
  for (let count = 0; count < times; count += 1) {
    vi.mocked(action).mockRejectedValueOnce(LOST);
  }
};

/** サーバーでの処理は済ませ、応答だけを `times` 回落とす */
export const loseAnswers = <Args extends unknown[], Answer>(
  action: Action<Args, Answer>,
  times: number,
) => {
  const mocked = vi.mocked(action);
  const run = mocked.getMockImplementation();
  if (run === undefined) throw new Error('アクションがありません');
  for (let count = 0; count < times; count += 1) {
    mocked.mockImplementationOnce(async (...args) => {
      await run(...args);
      throw LOST;
    });
  }
};
