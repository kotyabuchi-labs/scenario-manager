import { z } from 'zod';

import {
  type LegacyManifest,
  legacyEntrySchema,
  legacyKey,
  legacyManifestSchema,
} from './legacy';

/** 登録目録の保存先。 */
export const TEST_REGISTRATIONS_PATH =
  'e2e/ledger/test-registrations.generated.json';

const text = z.string().trim().min(1);

/** case の tag で結んだ test の登録目録（profile を問わない）。tag の無い test と setup は持たない。 */
export const testRegistrationsSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    tests: z.array(
      legacyEntrySchema.extend({ caseId: text, variant: text, binding: text }),
    ),
    groups: legacyManifestSchema.shape.groups,
  })
  .superRefine(({ tests }, context) => {
    const keys = new Set<string>();
    for (const entry of tests) {
      if (keys.has(entry.key))
        context.addIssue({
          code: 'custom',
          message: `登録identity重複: ${entry.key}`,
        });
      if (entry.key !== legacyKey(entry.profile, entry))
        context.addIssue({
          code: 'custom',
          message: `登録identityがフィールドと一致しません: ${entry.key}`,
        });
      keys.add(entry.key);
    }
  });

/** 列挙した目録から、tag で結んだ登録と serial suite だけを取り出す。 */
export const toTestRegistrations = (legacy: LegacyManifest) =>
  testRegistrationsSchema.parse({
    schemaVersion: 1,
    tests: legacy.registered,
    groups: legacy.groups,
  });

type TestRegistrations = z.infer<typeof testRegistrationsSchema>;
export type { TestRegistrations };
