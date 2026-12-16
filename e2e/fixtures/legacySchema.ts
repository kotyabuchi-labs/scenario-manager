import { z } from 'zod';

import { fixtureActorSchema, fixtureOwnerSchema } from './fixtureSchema';

export const LEGACY_STATE_FILE = 'e2e/.auth/user.json';

export const legacyProjectSchema = z.enum([
  'chromium',
  'mobile-chrome',
  'chromium-auth',
  'mobile-chrome-auth',
]);

/**
 * 構成ごとの worker 数。未ログインの構成は DB に書き込まず、ログイン状態も持たないので並列に流す。
 * ログインの構成は共有の利用者とテスト間の順序に頼るため1本ずつ流す。
 * 2 は CI（4 vCPU）で Next と Supabase を同じ機械に載せたまま流せる数（isolated と同じ）。
 */
export const LEGACY_WORKERS = {
  chromium: 2,
  'mobile-chrome': 2,
  'chromium-auth': 1,
  'mobile-chrome-auth': 1,
} as const satisfies Record<z.infer<typeof legacyProjectSchema>, number>;

export const legacyContextSchema = z.strictObject({
  schemaVersion: z.literal(1),
  owner: fixtureOwnerSchema.extend({
    project: legacyProjectSchema,
    workerIndex: z.literal(0),
    caseId: z.literal('legacy-suite'),
    retry: z.literal(0),
  }),
  ownerTag: z.string().regex(/^[a-f0-9]{64}$/),
  actor: fixtureActorSchema.options[1].extend({
    kind: z.literal('creator-only'),
  }),
  startedAt: z.iso.datetime(),
  stateHash: z.string().regex(/^[a-f0-9]{64}$/),
});

type LegacyProject = z.infer<typeof legacyProjectSchema>;
type LegacyContext = z.infer<typeof legacyContextSchema>;
export type { LegacyProject, LegacyContext };
