import { describe, expect, it } from 'vitest';

import { listCommonTargets } from './commonTargets';
import { emptyCommonState } from './fixtures/commonCriteria';

import type { Contract } from '../../e2e/ledger/schema';
import type { Inventory } from './inventorySchema';

type Node = Inventory['nodes'][number];
type Binding = Inventory['surfaceAnalysis']['bindings'][number];
type Resolution = Binding['branches'][number]['resolution'];

const scopesOf = (
  id: string,
  kind: Node['kind'],
  file: string,
  classification?: Contract['classification'],
) => {
  const { inventory, ledger } = emptyCommonState();
  inventory.nodes = [
    { id, kind, source: { file, line: 1, column: 1 }, slots: [] },
  ];
  if (classification)
    ledger.contracts.push({
      target: id,
      classification,
      requirements: [],
      notApplicable: [],
    });
  return [...(listCommonTargets(inventory, ledger).get(id) ?? [])].sort();
};

const scopesOfBinding = (
  resolutions: Resolution[],
  kind: Binding['entry']['kind'] = 'product',
) => {
  const { inventory, ledger } = emptyCommonState();
  inventory.surfaceAnalysis.bindings = [
    {
      id: 'surface:save',
      siteId: 'site:save',
      entry: { kind, id: 'page:src/app/page.tsx' },
      mountSiteIds: [],
      branches: resolutions.map((resolution) => ({
        role: 'handler',
        flow: [],
        resolution,
      })),
      bindingDigest: 'a'.repeat(64),
    },
  ];
  return [...(listCommonTargets(inventory, ledger).get('surface:save') ?? [])];
};

const LIB = 'src/lib/notify.ts';
const WORKER = 'src/workers/discord-bot/index.ts';
const WORKER_LIB = 'src/workers/discord-bot/send.ts';

describe('入口に当てはまる共通要件の種類', () => {
  it.each([
    ['page', ['screen']],
    ['layout', ['screen']],
    ['api', ['http-api', 'server-read', 'server-write']],
    ['action', ['server-read', 'server-write']],
    ['rpc', ['server-read', 'server-write']],
    ['function', []],
  ] as const)('契約の無い %s', (kind, expected) => {
    expect(scopesOf(`${kind}:x`, kind, LIB)).toEqual(expected);
  });

  it.each([
    ['api', 'read', ['http-api', 'server-read']],
    ['action', 'write', ['server-write']],
    ['function', 'read', ['server-read']],
    ['function', 'write', ['server-write']],
    ['function', 'support', []],
  ] as const)('契約で %s を %s に分類したとき', (kind, classification, expected) => {
    expect(scopesOf(`${kind}:x`, kind, LIB, classification)).toEqual(expected);
  });

  it('Worker の index.ts のハンドラーは、契約が無くても裏の処理として数える', () => {
    expect(
      scopesOf(`function:${WORKER}#default/scheduled`, 'function', WORKER),
    ).toEqual(['background']);
  });

  it.each([
    ['index.ts の内部の関数', `function:${WORKER}#send`, WORKER],
    ['ほかのファイルの関数', `function:${WORKER_LIB}#a/b`, WORKER_LIB],
  ])('Worker の%sは、契約が無ければ数えない', (_name, id, file) => {
    expect(scopesOf(id, 'function', file)).toEqual([]);
  });

  it('Worker の内部の関数も、契約があれば裏の処理として数える', () => {
    expect(
      scopesOf(`function:${WORKER_LIB}#send`, 'function', WORKER_LIB, 'write'),
    ).toEqual(['background', 'server-write']);
  });
});

describe('画面操作', () => {
  it('通信しない・解決できない操作も、人が判定するまで対象に残す', () => {
    expect(scopesOfBinding([{ kind: 'local' }])).toEqual(['screen-operation']);
  });

  it.each([
    ['渡されていない操作', { kind: 'optional-absent' }],
    ['外部サイトへの移動', { kind: 'external-navigation' }],
  ] as [string, Resolution][])('%sだけなら数えない', (_name, resolution) => {
    expect(scopesOfBinding([resolution])).toEqual([]);
  });

  it('Story だけにある操作は数えない', () => {
    expect(scopesOfBinding([{ kind: 'local' }], 'storybook')).toEqual([]);
  });
});
