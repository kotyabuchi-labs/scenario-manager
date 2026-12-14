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
  fetchQuery(options: unknown): Promise<unknown>;
}
export declare const environmentManager: { isServer(): boolean };`,
};

const resolutionOf = (source: string, extra: Record<string, string> = {}) => {
  const { candidate, resolve } = setup(source, { ...tanstack, ...extra });
  const { bindings } = resolve([candidate(0)]);
  return bindings[0]?.branches[0]?.resolution;
};

describe('TanStack Queryのキャッシュ操作', () => {
  it('QueryClientの作成と取得済みデータの無効化を、到達先のない処理として通す', () => {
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
};
const handler = async () => {
  await save();
  markDirty();
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('無効化以外のQueryClientのメソッドは、取得処理を走らせうるので確定しない', () => {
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
});
