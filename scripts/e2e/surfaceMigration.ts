import { isNil } from 'ramda';

import { deficiencyKey, orderedBindings } from './ledgerIdentity';
import {
  surfaceMigrationSchema,
  surfacePendingItemSchema,
  surfacePendingSchema,
} from './surfaceMigrationSchema';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';

import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import type {
  SurfaceMigration,
  SurfacePending,
  SurfacePendingItem,
} from './surfaceMigrationSchema';
import type { SurfaceDeficiencyReason } from './surfacePendingDiagnostic';

const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');

/** 表示位置や台帳の記述順に依存しない不足キーを作る。 */
export const surfacePendingKey = (input: SurfacePendingItem) => {
  const item = surfacePendingItemSchema.parse(input);
  return item.category === 'deficiency'
    ? JSON.stringify([item.category, deficiencyKey(item.deficiency)])
    : JSON.stringify([
        item.category,
        item.entry.kind,
        item.entry.id,
        item.mountSiteIds,
        item.category === 'unresolved-binding'
          ? item.surfaceId
          : (item.siteId ?? null),
        item.code,
        item.anchor.ownerId,
        item.anchor.syntaxHash,
        item.anchor.occurrence,
        item.bindingDigest ?? null,
      ]);
};

const normalizePending = (input: SurfacePending) => {
  const { items, schemaVersion } = surfacePendingSchema.parse(input);
  const keys = new Set<string>();
  const entries = items.map((item) => {
    const key = surfacePendingKey(item);
    if (keys.has(key)) throw new Error('UI不足のキーが重複しています。');
    keys.add(key);
    if (item.category === 'deficiency' && !isNil(item.deficiency.actorBindings))
      item.deficiency.actorBindings = orderedBindings(
        item.deficiency.actorBindings,
      );
    return { key, item };
  });
  entries.sort((left, right) =>
    left.key < right.key ? -1 : left.key > right.key ? 1 : 0,
  );
  return { schemaVersion, items: entries.map(({ item }) => item) };
};

/** UI不足の保存形式を正規化する。 */
export const serializeSurfacePending = (input: SurfacePending) =>
  `${JSON.stringify(normalizePending(input), null, 2)}\n`;

export const surfacePendingDigest = (input: SurfacePending) =>
  digest(serializeSurfacePending(input));

export const surfaceMigrationDigest = (input: SurfaceMigration) =>
  digest(`${JSON.stringify(surfaceMigrationSchema.parse(input))}\n`);

const findAddedPending = (base: SurfacePending, current: SurfacePending) => {
  const allowed = new Set(normalizePending(base).items.map(surfacePendingKey));
  return normalizePending(current).items.filter(
    (item) => !allowed.has(surfacePendingKey(item)),
  );
};

type SavedSurfaceState = {
  pending: SurfacePending;
  migration: SurfaceMigration;
};

const assertSavedPending = (head: SurfacePending, current: SurfacePending) => {
  if (!isDeepStrictEqual(normalizePending(head), normalizePending(current)))
    throw new Error('保存UI不足が現在の観測と一致しません。');
};

/** 初期移行で記録した履歴の変更を拒否する。 */
export const assertSurfaceMigrationUnchanged = (
  base: SurfaceMigration,
  head: SurfaceMigration,
) => {
  if (
    !isDeepStrictEqual(
      surfaceMigrationSchema.parse(base),
      surfaceMigrationSchema.parse(head),
    )
  )
    throw new Error('既存のUI初期移行記録は変更できません。');
};

/** 移行履歴と保存済みの観測を照合し、承認対象になる追加保留を返す。 */
export const checkSurfacePending = ({
  base,
  head,
  current,
  allowDiagnostics,
  isUpdate,
  isSiteChanged,
}: {
  base: SavedSurfaceState;
  head: SavedSurfaceState;
  current: SurfacePending;
  // 診断と、変更されていないsiteの契約待ちを承認候補にできる。
  allowDiagnostics?: boolean;
  // updateの追加拒否では、rebaselineを案内する。
  isUpdate?: boolean;
  isSiteChanged?: (target: string) => boolean;
}) => {
  assertSurfaceMigrationUnchanged(base.migration, head.migration);
  const added = findAddedPending(base.pending, current);
  const addedKeys = new Set(added.map(surfacePendingKey));
  const reasons = new Map<SurfacePendingItem, SurfaceDeficiencyReason>();
  const rejected = normalizePending(current).items.filter((item) => {
    const isAdded = addedKeys.has(surfacePendingKey(item));
    if (item.category === 'deficiency') {
      // 初期移行の履歴検査では従来の集合制約を維持する。
      if (!isNil(isSiteChanged) && isSiteChanged(item.deficiency.target)) {
        reasons.set(
          item,
          isAdded
            ? 'UI_SURFACE_NEW_DEFICIENCY_CHANGED'
            : 'UI_SURFACE_EXISTING_DEFICIENCY_CHANGED',
        );
        return true;
      }
      if (isAdded && allowDiagnostics !== true) {
        if (!isNil(isSiteChanged))
          reasons.set(
            item,
            isUpdate
              ? 'UI_SURFACE_DEFICIENCY_UPDATE_REQUIRES_REBASELINE'
              : 'UI_SURFACE_DEFICIENCY_UNAPPROVED',
          );
        return true;
      }
      return isAdded && isNil(isSiteChanged);
    }
    return isAdded && allowDiagnostics !== true;
  });
  if (rejected.length) throw new SurfacePendingSubsetError(rejected, reasons);
  assertSavedPending(head.pending, current);
  return added;
};

export type { SavedSurfaceState };
