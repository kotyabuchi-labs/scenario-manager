import { describe, expect, it, vi } from 'vitest';

import { readAllRows, readAllRowsByIds } from '../readAllRows';

import type { PostgrestSingleResponse } from '@supabase/supabase-js';

const respond = (data: number[]): PostgrestSingleResponse<number[]> => ({
  data,
  error: null,
  count: null,
  status: 200,
  statusText: 'OK',
});
const serve = (rows: number[]) =>
  vi.fn(async (from: number, to: number) => respond(rows.slice(from, to + 1)));
const numbers = (length: number) => Array.from({ length }, (_, i) => i);

describe('readAllRows', () => {
  it('1回の上限を超える行も、並びを保ってすべて読む', async () => {
    const readPage = serve(numbers(2500));

    expect(await readAllRows(readPage)).toEqual({
      success: true,
      data: numbers(2500),
    });
    expect(readPage.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it('途中で失敗したら、読めた分を返さずに失敗を返す', async () => {
    const readPage = vi
      .fn()
      .mockResolvedValueOnce(respond(numbers(1000)))
      .mockResolvedValueOnce({ data: null, error: { message: '切れた' } });

    expect(await readAllRows(readPage)).toEqual({
      success: false,
      error: { message: '切れた' },
    });
  });
});

describe('readAllRowsByIds', () => {
  it('ID を100件ずつに分けて、すべての分の行を読む', async () => {
    const ids = numbers(250).map(String);
    const readPage = vi.fn(async (chunk: string[], from: number, to: number) =>
      respond(chunk.slice(from, to + 1).map(Number)),
    );

    expect(await readAllRowsByIds(ids, readPage)).toEqual({
      success: true,
      data: numbers(250),
    });
    expect(readPage.mock.calls.map(([chunk]) => chunk.length)).toEqual([
      100, 100, 50,
    ]);
  });

  it('ID が無ければ、問い合わせない', async () => {
    const readPage = vi.fn();

    expect(await readAllRowsByIds([], readPage)).toEqual({
      success: true,
      data: [],
    });
    expect(readPage).not.toHaveBeenCalled();
  });
});
