import { describe, expect, it } from 'vitest';

import {
  SAVE,
  createSurfaceCallbackFixture as setup,
} from '../fixtures/surfaceCallbacks';

const tanstack = {
  'node_modules/@tanstack/react-query/index.d.ts': `
export declare class QueryCache {
  constructor(config?: { onError?: (error: unknown) => void });
}
export declare class QueryClient {
  constructor(config?: { queryCache?: QueryCache; defaultOptions?: unknown });
  invalidateQueries(filters?: { queryKey?: readonly unknown[] }): Promise<void>;
  removeQueries(filters?: { queryKey?: readonly unknown[] }): void;
  fetchQuery(options: unknown): Promise<unknown>;
}
export declare const environmentManager: { isServer(): boolean };
type QueryResult = {
  refetch(options?: { cancelRefetch?: boolean } | (() => unknown)): Promise<unknown>;
  fetchNextPage(options?: { cancelRefetch?: boolean }): Promise<unknown>;
  promise(): Promise<unknown>;
};
export declare const useQuery: (options: unknown) => QueryResult;
export declare const useInfiniteQuery: (options: unknown) => QueryResult;`,
};

const resolutionOf = (source: string, extra: Record<string, string> = {}) => {
  const { candidate, resolve } = setup(source, { ...tanstack, ...extra });
  const { bindings } = resolve([candidate(0)]);
  return bindings[0]?.branches[0]?.resolution;
};

describe('TanStack Queryのキャッシュ操作', () => {
  it('QueryClientの作成と取得済みデータの無効化・破棄を、到達先のない処理として通す', () => {
    const resolution = resolutionOf(`
import { environmentManager, QueryCache, QueryClient } from '@tanstack/react-query';
import { save } from './actions';
const makeClient = () =>
  new QueryClient({ queryCache: new QueryCache({ onError: () => {} }) });
let browserClient: QueryClient | undefined;
const getClient = () => {
  if (environmentManager.isServer()) return makeClient();
  browserClient ??= makeClient();
  return browserClient;
};
const markDirty = () => {
  void getClient().invalidateQueries({ queryKey: ['sessions'] });
  getClient().removeQueries({ queryKey: ['users'] });
};
const handler = async () => {
  await save();
  markDirty();
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('無効化・破棄以外のQueryClientのメソッドは、取得処理を走らせうるので確定しない', () => {
    const resolution = resolutionOf(`
import { QueryClient } from '@tanstack/react-query';
const client = new QueryClient();
const handler = () => { void client.fetchQuery({}); };
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('同じ名前の自前のクラスは、パッケージのQueryClientとして扱わない', () => {
    const resolution = resolutionOf(
      `
import { QueryClient } from './fake-query';
const client = new QueryClient();
const handler = () => { void client.invalidateQueries(); };
const observed = [handler];`,
      {
        'src/fake-query.ts': `export class QueryClient {
  invalidateQueries() { return Promise.resolve(); }
}`,
      },
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('hookが返す取り直しと続きの取得を、到達先のない処理として通す', () => {
    const resolution = resolutionOf(`
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { save } from './actions';
const { fetchNextPage, refetch: reload } = useInfiniteQuery({});
const { refetch } = useQuery({});
const handler = async () => {
  await save();
  void fetchNextPage({ cancelRefetch: false });
  void reload({ cancelRefetch: false });
  void refetch();
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it.each([
    [
      '取得をやり直す関数ではないもの',
      'const { promise } = useQuery({});',
      'promise()',
    ],
    [
      '関数を渡した取り直し',
      'const { refetch } = useQuery({});',
      'refetch(later)',
    ],
    [
      '既定値で置き換わりうる取り直し',
      'const { refetch = later } = useQuery({});',
      'refetch()',
    ],
  ])('hookの戻り値でも、%sは確定しない', (_, binding, call) => {
    const resolution = resolutionOf(`
import { useQuery } from '@tanstack/react-query';
declare const later: () => Promise<unknown>;
${binding}
const handler = () => { void ${call}; };
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('同じ名前の自前のhookは、パッケージのhookとして扱わない', () => {
    const resolution = resolutionOf(
      `
import { useQuery } from './fake-query';
const { refetch } = useQuery();
const handler = () => { void refetch(); };
const observed = [handler];`,
      {
        'src/fake-query.ts': `export declare const useQuery: () => { refetch(): Promise<void> };`,
      },
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });
});
