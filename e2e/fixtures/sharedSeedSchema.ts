import { z } from 'zod';

import { fixtureActorSchema, fixtureOwnerSchema } from './fixtureSchema';

export const SHARED_SEED_STATE_FILE = 'e2e/.auth/user.json';

export const sharedSeedProjectSchema = z.enum([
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
export const SHARED_SEED_WORKERS = {
  chromium: 2,
  'mobile-chrome': 2,
  'chromium-auth': 1,
  'mobile-chrome-auth': 1,
} as const satisfies Record<z.infer<typeof sharedSeedProjectSchema>, number>;

export const sharedSeedContextSchema = z.strictObject({
  schemaVersion: z.literal(1),
  owner: fixtureOwnerSchema.extend({
    project: sharedSeedProjectSchema,
    workerIndex: z.literal(0),
    caseId: z.literal('shared-seed-suite'),
    retry: z.literal(0),
  }),
  ownerTag: z.string().regex(/^[a-f0-9]{64}$/),
  actor: fixtureActorSchema.options[1].extend({
    kind: z.literal('creator-only'),
  }),
  startedAt: z.iso.datetime(),
  stateHash: z.string().regex(/^[a-f0-9]{64}$/),
});

type SharedSeedProject = z.infer<typeof sharedSeedProjectSchema>;
type SharedSeedContext = z.infer<typeof sharedSeedContextSchema>;
export type { SharedSeedProject, SharedSeedContext };
