import { environmentManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getQueryClient, makeQueryClient } from '../queryClient';

describe('makeQueryClient', () => {
  it('一覧を60秒は新しいとみなし、ウィンドウに戻っても取り直さず、再試行は1回にする', () => {
    const queries = makeQueryClient().getDefaultOptions().queries;

    expect(queries?.staleTime).toBe(60_000);
    expect(queries?.refetchOnWindowFocus).toBe(false);
    expect(queries?.retry).toBe(1);
  });

  it('テスト用に再試行を止められる', () => {
    const queries = makeQueryClient({ retry: false }).getDefaultOptions()
      .queries;

    expect(queries?.retry).toBe(false);
  });
});

describe('getQueryClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('サーバーでは要求ごとに新しい QueryClient を作る', () => {
    vi.spyOn(environmentManager, 'isServer').mockReturnValue(true);

    expect(getQueryClient()).not.toBe(getQueryClient());
  });

  it('ブラウザでは同じ QueryClient を使い回す', () => {
    vi.spyOn(environmentManager, 'isServer').mockReturnValue(false);

    expect(getQueryClient()).toBe(getQueryClient());
  });
});
