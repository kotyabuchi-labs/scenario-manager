import { describe, expect, it } from 'vitest';

import { checkMovedScreens } from './movedScreens';

import type { PendingItem } from './baseline';
import type { Inventory, InventoryNode } from './inventorySchema';

const node = (input: Partial<InventoryNode> & Pick<InventoryNode, 'id'>) => ({
  kind: 'function' as const,
  source: { file: 'src/app/actions.ts', line: 1, column: 1 },
  slots: [],
  ...input,
});
const movedPage = node({
  id: 'page:src/app/terms/page.tsx',
  kind: 'page',
  source: { file: 'src/app/terms/page.spa.tsx', line: 1, column: 1 },
});
const pending = (target: string): PendingItem => ({
  category: 'deficiency',
  deficiency: {
    target,
    aspect: 'contract',
    layer: null,
    caseId: null,
    variant: null,
    actorBindings: null,
    profile: null,
    project: null,
    runtime: null,
  },
});
const lost = (
  targets: string[],
  nodes: InventoryNode[],
  isInBase: (file: string) => boolean = () => false,
) =>
  checkMovedScreens({
    inventory: {
      schemaVersion: 2,
      extractorVersion: '2',
      source: { fingerprint: '', files: [] },
      nodes,
      edges: [],
      diagnostics: [],
      surfaceAnalysis: {
        sites: [],
        bindings: [],
        diagnostics: [],
        storyReferences: [],
      },
    } satisfies Inventory,
    isInBase,
    basePending: targets.map(pending),
  }).map(({ subject }) => subject);

describe('checkMovedScreens', () => {
  const save = 'action:src/app/actions.ts#save';
  const handler = 'api:src/app/api/scenarios/[id]/reviews/route.ts#GET';

  it('画面を移す変更で消えた操作と保存の処理を挙げる', () => {
    expect(lost([save, 'surface:x'], [movedPage])).toEqual([save, 'surface:x']);
    expect(lost([movedPage.id], [movedPage])).toEqual([]);
  });

  it('画面を移さない変更で減らした操作は挙げない', () => {
    expect(lost([save], [])).toEqual([]);
    expect(lost([save], [movedPage], () => true)).toEqual([]);
  });

  it('画面を移さなくても、関数を残したまま入口でなくなった保存の処理は挙げる', () => {
    expect(
      lost([save], [node({ id: 'function:src/app/actions.ts#save' })]),
    ).toEqual([save]);
  });

  it('API は、同じ URL とメソッドが Hono に登録されていれば消えたとみなさない', () => {
    const api = (method: 'GET' | 'PUT') =>
      node({
        id: `api:${method} /api/scenarios/:id/reviews`,
        kind: 'api',
        method,
        url: '/api/scenarios/:id/reviews',
      });
    const route = 'route:src/app/api/scenarios/[id]/reviews/route.ts';
    expect(lost([handler, route], [movedPage, api('GET')])).toEqual([]);
    expect(lost([handler], [movedPage, api('PUT')])).toEqual([handler]);
  });
});
