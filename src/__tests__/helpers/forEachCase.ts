import { cleanup } from '@testing-library/react';

type CaseHooks = { setUp: () => void; tearDown: () => void };

/**
 * 1つの test の中で、条件ごとに画面を作り直して確かめる関数を作る。
 * criteria を結ぶ test は it.each で書けないため。setUp・tearDown には、test の前後と同じ処理を渡す。
 */
export const createForEachCase =
  ({ setUp, tearDown }: CaseHooks) =>
  async <T>(cases: readonly T[], run: (value: T) => Promise<void>) => {
    for (const value of cases) {
      cleanup();
      tearDown();
      setUp();
      try {
        await run(value);
      } catch (cause) {
        throw new Error(`条件 ${JSON.stringify(value)} で失敗`, { cause });
      }
    }
  };
