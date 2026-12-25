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

type LedgerMigrations = z.infer<typeof migrationsSchema>;
export type { LedgerMigrations };
