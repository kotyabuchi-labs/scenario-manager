import { renameSync } from 'node:fs';

/** Windows で、ウイルス対策・検索の索引・ファイル監視が対象を一瞬開いているだけのときに出る拒否 */
const TRANSIENT_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);
/** 再試行の前に待つ時間。合計で約2.7秒まで待つ */
const RETRY_DELAYS_MS = [10, 20, 50, 100, 100, 200, 200, 500, 500, 1000];

const sleepSync = (milliseconds: number) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
};

const isTransient = (error: unknown) =>
  error instanceof Error &&
  'code' in error &&
  TRANSIENT_CODES.has(String(error.code));

/**
 * 一時ファイルで対象を置き換える rename を、一時的な拒否に限って少し待って再試行する。
 * graceful-fs が非同期の rename に行っているのと同じ考え方を、同期の書き込みにも使う。
 */
export const renameReplacingSync = (
  from: string,
  to: string,
  options: {
    rename: (from: string, to: string) => void;
    sleep: (milliseconds: number) => void;
  } = { rename: renameSync, sleep: sleepSync },
) => {
  for (const delay of [...RETRY_DELAYS_MS, undefined]) {
    try {
      options.rename(from, to);
      return;
    } catch (error) {
      if (delay === undefined || !isTransient(error)) throw error;
      options.sleep(delay);
    }
  }
};
