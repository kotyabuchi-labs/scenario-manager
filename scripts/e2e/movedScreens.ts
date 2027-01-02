import { isNil } from 'ramda';

import { routeFileName } from './extractors/routes';

import type { LedgerIssue } from '../../e2e/ledger/schema';
import type { PendingBaseline } from './baseline';
import type { Inventory } from './inventorySchema';
import type { SurfacePending } from './surfaceMigrationSchema';

// API の入口は、移すときに URL で呼ぶ ID へ変わる。新しい入口は契約が要るので、増えた側で止まる。
const RENAMED_TARGET = /^(?:api|route):/u;

/**
 * 画面を Next.js から移す変更で、契約の無い操作と保存の処理が消えていないかを確かめる。
 * 契約のあるものは宛先切れで止まるが、契約の無いものは不足の記録が減るだけで、改善と見分けられない。
 */
export const checkMovedScreens = ({
  inventory,
  isInBase,
  basePending,
}: {
  inventory: Inventory;
  isInBase: (file: string) => boolean;
  basePending: { core: PendingBaseline; surface: SurfacePending };
}): LedgerIssue[] => {
  const moved = inventory.nodes.some(
    ({ source: { file } }) =>
      routeFileName(file, new Set()) !== file && !isInBase(file),
  );
  if (!moved) return [];
  const current = new Set([
    ...inventory.nodes.map(({ id }) => id),
    ...inventory.surfaceAnalysis.bindings.map(({ id }) => id),
  ]);
  const targets = [...basePending.core.items, ...basePending.surface.items].map(
    (item) =>
      item.category === 'deficiency'
        ? item.deficiency.target
        : item.category === 'unresolved-binding'
          ? item.surfaceId
          : undefined,
  );
  return [...new Set(targets)].flatMap((target) =>
    isNil(target) || current.has(target) || RENAMED_TARGET.test(target)
      ? []
      : [
          {
            code: 'MOVED_SCREEN_LOST_TARGET',
            subject: target,
            message:
              '画面を移す変更で、操作か保存の処理が台帳から消えました。抽出器が新しい書き方を見つけられているかを確かめてください。画面の操作を減らす変更は、移す変更と分けてください',
          },
        ],
  );
};
