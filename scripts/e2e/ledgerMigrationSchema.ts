import { isNil } from 'ramda';
import { z } from 'zod';

import { policyMigrationSchema } from './policy';

const sha = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
const migrationEntrySchema = z.strictObject({
  base: sha,
  policy: z.array(policyMigrationSchema),
});
export const migrationsSchema = z.strictObject({
  schemaVersion: z.literal(1),
  entries: z.array(migrationEntrySchema),
});

// TODO: 比較元（develop）の migrations.json から旧テストの3欄が消えたら、この読み替えごと消す
// （docs/plans/legacy-removal.md の Batch 5）。旧テストの区分を消す PR の比較元だけが3欄を持つ。
const RETIRED_LEGACY_FIELDS = ['legacy', 'deferredLive', 'appRetire'];
export const dropRetiredLegacyFields = (value: unknown): unknown => {
  if (typeof value !== 'object' || isNil(value) || !('entries' in value))
    return value;
  const { entries } = value;
  if (!Array.isArray(entries)) return value;
  return {
    ...value,
    entries: entries.map((entry: unknown) =>
      typeof entry === 'object' && !isNil(entry)
        ? Object.fromEntries(
            Object.entries(entry).filter(
              ([key]) => !RETIRED_LEGACY_FIELDS.includes(key),
            ),
          )
        : entry,
    ),
  };
};

type LedgerMigrations = z.infer<typeof migrationsSchema>;
export type { LedgerMigrations };
