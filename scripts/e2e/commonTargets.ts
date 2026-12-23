import { isNil } from 'ramda';

import type { Ledger } from '../../e2e/ledger/schema';
import type { CriterionScope } from './criteria';
import type { Inventory } from './inventorySchema';

type SurfaceBinding = Inventory['surfaceAnalysis']['bindings'][number];

const WORKERS_DIR = 'src/workers/';
const WORKER_ENTRY_FILE = /^src\/workers\/[^/]+\/index\.ts$/;
const COMMUNICATING_TARGET = /^(?:action|api|rpc):/;

// index.ts のハンドラー（scheduled など）だけを入口とし、内部の関数は契約があるときだけ数える。
const isWorkerEntry = ({ id, source }: Inventory['nodes'][number]) =>
  WORKER_ENTRY_FILE.test(source.file) &&
  /^[^/]+\/[^/]+$/.test(id.split('#')[1] ?? '');

/** 抽出した入口ごとに、当てはまる共通要件の種類を返す。 */
export const listCommonTargets = (inventory: Inventory, ledger: Ledger) => {
  const targets = new Map<string, Set<CriterionScope>>();
  const add = (target: string, scope: CriterionScope) =>
    targets.set(target, (targets.get(target) ?? new Set()).add(scope));
  const classifications = new Map(
    ledger.contracts.map(({ target, classification }) => [
      target,
      classification,
    ]),
  );
  for (const node of inventory.nodes) {
    const { id, kind } = node;
    const classification = classifications.get(id);
    if (kind === 'page' || kind === 'layout') add(id, 'screen');
    if (kind === 'api') add(id, 'http-api');
    if (
      kind === 'api' ||
      kind === 'action' ||
      kind === 'rpc' ||
      (kind === 'function' &&
        !isNil(classification) &&
        classification !== 'support')
    ) {
      // 契約が無く読み書きを決められない入口には、両方の要件を当てる。
      if (classification !== 'write') add(id, 'server-read');
      if (classification !== 'read') add(id, 'server-write');
    }
    if (
      kind === 'function' &&
      node.source.file.startsWith(WORKERS_DIR) &&
      (isWorkerEntry(node) || !isNil(classification))
    )
      add(id, 'background');
  }
  for (const { id, entry, branches } of inventory.surfaceAnalysis.bindings) {
    // local と未解決にも通信を含むことがあるため、人が免除と判定するまで対象に残す。
    if (
      entry.kind === 'product' &&
      branches.some(
        ({ resolution: { kind } }) =>
          kind !== 'optional-absent' && kind !== 'external-navigation',
      )
    )
      add(id, 'screen-operation');
  }
  return targets;
};

/** 解析で、Action・API・RPC を呼ぶと分かっている画面操作か。 */
export const isCommunicating = ({ branches }: SurfaceBinding) =>
  branches.some(
    ({ resolution }) =>
      'targetIds' in resolution &&
      resolution.targetIds.some((target) => COMMUNICATING_TARGET.test(target)),
  );
