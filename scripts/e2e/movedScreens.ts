import { isNil } from 'ramda';

import { extractRoutes, routeFileName } from './extractors/routes';

import type { LedgerIssue } from '../../e2e/ledger/schema';
import type { PendingItem } from './baseline';
import type { Inventory } from './inventorySchema';
import type { SurfacePendingItem } from './surfaceMigrationSchema';

/** 動的な区切りを `*` にそろえ、Next.js の `[id]` と Hono の `:id` を同じ URL とみなす。 */
const urlPattern = (url: string) =>
  url
    .split('/')
    .map((segment) => (/^(?:\[|:)/u.test(segment) ? '*' : segment))
    .join('/');

/** Route Handler の ID（`api:src/app/…/route.ts#GET`・`route:src/app/…/route.ts`）が受けていた URL。 */
const routeHandlerUrl = (target: string) => {
  const [, file, method] =
    /^(?:api|route):(src\/app\/[^#]+)(?:#(.+))?$/u.exec(target) ?? [];
  const url = isNil(file) ? undefined : extractRoutes([file]).nodes[0]?.url;
  return isNil(url) ? undefined : { pattern: urlPattern(url), method };
};

const pendingTarget = (item: PendingItem | SurfacePendingItem) => {
  if (item.category === 'deficiency') return item.deficiency.target;
  return item.category === 'unresolved-binding' ? item.surfaceId : undefined;
};

/**
 * Next.js から移す変更で、契約の無い操作・保存の処理・API が消えていないかを確かめる。
 * 契約のあるものは宛先切れで止まるが、契約の無いものは不足の記録が減るだけで、改善と見分けられない。
 */
export const checkMovedScreens = ({
  inventory,
  isInBase,
  basePending,
}: {
  inventory: Inventory;
  isInBase: (file: string) => boolean;
  basePending: readonly (PendingItem | SurfacePendingItem)[];
}): LedgerIssue[] => {
  const hasMovedScreen = inventory.nodes.some(
    ({ source: { file } }) =>
      routeFileName(file, new Set()) !== file && !isInBase(file),
  );
  const current = new Set([
    ...inventory.nodes.map(({ id }) => id),
    ...inventory.surfaceAnalysis.bindings.map(({ id }) => id),
  ]);
  const apis = inventory.nodes.flatMap(({ kind, url, method }) =>
    kind === 'api' && !isNil(url) ? [{ pattern: urlPattern(url), method }] : [],
  );
  const isLost = (target: string) => {
    if (current.has(target)) return false;
    // API は、移すと URL で呼ぶ ID に変わる。同じ URL が残っていれば消えていない。
    const handler = routeHandlerUrl(target);
    if (
      !isNil(handler) &&
      apis.some(
        ({ pattern, method }) =>
          pattern === handler.pattern &&
          (isNil(handler.method) || method === handler.method),
      )
    )
      return false;
    // 関数が残っているのに入口でなくなった保存の処理は、画面を移さない変更でも、登録の漏れとみなす。
    return (
      hasMovedScreen || current.has(target.replace(/^action:/u, 'function:'))
    );
  };
  return [...new Set(basePending.map(pendingTarget))].flatMap((target) =>
    isNil(target) || !isLost(target)
      ? []
      : [
          {
            code: 'MOVED_SCREEN_LOST_TARGET',
            subject: target,
            message:
              '移す変更で、操作・保存の処理・API のどれかが台帳から消えました。登録の漏れか、抽出器が見つけられない書き方になっていないかを確かめてください。画面の操作を減らす変更は、移す変更と分けてください',
          },
        ],
  );
};
