import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { revalidateSession } from '../revalidateSession';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

describe('セッションの再検証', () => {
  beforeEach(() => vi.clearAllMocks());
  it('両詳細と3一覧を更新する', () => {
    revalidateSession('id');
    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path)).toEqual([
      '/sessions/id',
      '/recruitments/id',
      '/sessions',
      '/sessions/history',
      '/recruitments',
    ]);
  });
});
