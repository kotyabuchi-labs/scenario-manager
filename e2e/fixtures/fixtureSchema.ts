import { z } from 'zod';

import { environmentLeaseSchema } from '../../scripts/e2e/environmentSchema';

const ulid = z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
const uuid = z.uuid();

/** 旧シナリオ絞り込みの実タグ名。検索語と所有照合で同じ値を使う。 */
export const sharedSeedFilterTagName = (ownerTag: string) =>
  `legacy-filter-${ownerTag}`;
/** シナリオ検索の統合テストのタグ名。前の部分で所有を照合し、後ろの名前でcase内のタグを見分ける。 */
export const scenarioSearchTagName = (ownerTag: string, name: string) =>
  `search-${ownerTag}-${name}`;
/** 登録画面のisolatedのcaseで選ぶタグの名前。画面の幅に収まるよう、所有の印は先頭だけを使う。 */
export const scenarioCreateTagName = (ownerTag: string) =>
  `create-${ownerTag.slice(0, 12)}`;
const ISOLATED_PROJECTS = ['chromium', 'mobile-chrome'];
export const fixtureOwnerSchema = z.strictObject({
  lease: environmentLeaseSchema,
  project: z.string().min(1).max(100),
  workerIndex: z.number().int().nonnegative(),
  caseId: z.string().min(1).max(500),
  retry: z.number().int().nonnegative(),
});
export const fixtureActorSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('anonymous') }),
  z.strictObject({
    kind: z.enum([
      'creator-only',
      'keeper-only',
      'applicant',
      'confirmed-player',
      'outsider',
      // 通知のcaseだけで作る。users.role が MODERATOR になる。
      'moderator',
    ]),
    authUserId: uuid,
    appUserId: ulid,
  }),
]);
export const fixtureResourceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('auth-user'), id: uuid }),
  z.strictObject({ kind: z.literal('users'), id: ulid, authUserId: uuid }),
  z.strictObject({ kind: z.literal('scenarios'), id: ulid, createdBy: ulid }),
  z.strictObject({
    kind: z.literal('tags'),
    id: ulid,
    name: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal('scenario_tags'),
    scenarioId: ulid,
    tagId: ulid,
  }),
  z.strictObject({ kind: z.literal('feedbacks'), id: ulid, userId: ulid }),
  z.strictObject({
    kind: z.literal('feedback_comments'),
    id: ulid,
    feedbackId: ulid,
    userId: ulid,
  }),
  z.strictObject({
    kind: z.literal('feedback_votes'),
    feedbackId: ulid,
    userId: ulid,
  }),
  // 1つの投稿に1つまで。主キーは投稿のID。
  z.strictObject({ kind: z.literal('feedback_elements'), feedbackId: ulid }),
  // 状態を変えるとトリガーが作る。変えた人は退会で null になる。
  z.strictObject({
    kind: z.literal('feedback_status_history'),
    feedbackId: ulid,
    changedAt: z.iso.datetime({ offset: true }),
    changedBy: ulid.nullable(),
  }),
  z.strictObject({
    kind: z.literal('game_sessions'),
    id: ulid,
    createdBy: ulid,
  }),
  z.strictObject({
    kind: z.literal('session_participants'),
    sessionId: ulid,
    userId: ulid,
  }),
  z.strictObject({
    kind: z.literal('user_scenario_preferences'),
    scenarioId: ulid,
    userId: ulid,
  }),
  z.strictObject({
    kind: z.literal('user_reviews'),
    id: ulid,
    scenarioId: ulid,
    userId: ulid,
  }),
  z.strictObject({
    kind: z.literal('video_links'),
    id: ulid,
    scenarioId: ulid,
    sessionId: ulid,
    createdBy: ulid,
  }),
  z.strictObject({
    kind: z.literal('session_links'),
    id: ulid,
    sessionId: ulid,
  }),
  z.strictObject({
    kind: z.literal('session_availability_time_blocks'),
    id: ulid,
    sessionId: ulid,
    userId: ulid,
  }),
  z.strictObject({
    kind: z.literal('game_schedule_time_blocks'),
    id: ulid,
    sessionId: ulid,
    createdBy: ulid,
  }),
  z.strictObject({
    kind: z.literal('user_follows'),
    followerId: ulid,
    followeeId: ulid,
  }),
  // トリガーが作る。操作した人は退会で null になる。
  z.strictObject({
    kind: z.literal('notifications'),
    id: uuid,
    recipientId: ulid,
    actorId: ulid.nullable(),
  }),
]);

/** DBの主キーだけから種類付きの識別子を作る。名前prefixは使用しない。 */
export const fixtureResourceKey = (resource: FixtureResource): string => {
  switch (resource.kind) {
    case 'session_participants':
      return `${resource.kind}:${resource.sessionId}:${resource.userId}`;
    case 'feedback_votes':
      return `${resource.kind}:${resource.feedbackId}:${resource.userId}`;
    case 'feedback_elements':
      return `${resource.kind}:${resource.feedbackId}`;
    case 'feedback_status_history':
      return `${resource.kind}:${resource.feedbackId}:${resource.changedAt}`;
    case 'user_scenario_preferences':
      return `${resource.kind}:${resource.scenarioId}:${resource.userId}`;
    case 'scenario_tags':
      return `${resource.kind}:${resource.scenarioId}:${resource.tagId}`;
    case 'user_follows':
      return `${resource.kind}:${resource.followerId}:${resource.followeeId}`;
    default:
      return `${resource.kind}:${resource.id}`;
  }
};

export const fixtureCleanupSchema = z
  .strictObject({
    status: z.enum(['complete', 'incomplete']),
    remaining: z.array(fixtureResourceSchema),
    issues: z.array(
      z.strictObject({
        code: z.enum([
          'OWNERSHIP_MISMATCH',
          'RESOURCE_REAPPEARED',
          'REFERENCE_REMAINS',
          'OBSERVATION_FAILED',
          'DELETE_FAILED',
          'JOURNAL_SAVE_FAILED',
        ]),
        resource: z.string(),
        reference: z
          .strictObject({
            table: z.string().regex(/^[a-z_]+$/),
            column: z.string().regex(/^[a-z_]+$/),
          })
          .optional(),
      }),
    ),
  })
  .superRefine((value, context) => {
    if (
      value.status === 'complete' &&
      (value.remaining.length > 0 || value.issues.length > 0)
    )
      context.addIssue({
        code: 'custom',
        message: '残留または問題があるcleanupは完了ではありません。',
      });
  });

export const fixtureManifestSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    owner: fixtureOwnerSchema,
    ownerTag: z.string().regex(/^[a-f0-9]{64}$/),
    resources: z.array(
      z.strictObject({
        resource: fixtureResourceSchema,
        status: z.enum(['reserved', 'created', 'removed']),
      }),
    ),
    cleanup: fixtureCleanupSchema.nullable(),
  })
  .superRefine((manifest, context) => {
    if (
      manifest.cleanup?.status === 'complete' &&
      manifest.resources.some((entry) => entry.status !== 'removed')
    )
      context.addIssue({
        code: 'custom',
        message: 'cleanup完了には全所有IDの削除確認が必要です。',
      });
    const resources = manifest.resources.map((entry) => entry.resource);
    const keys = resources.map(fixtureResourceKey);
    if (new Set(keys).size !== keys.length)
      context.addIssue({
        code: 'custom',
        message: '所有resourceが重複しています。',
      });
    const has = (kind: FixtureResource['kind'], id: string) =>
      keys.includes(`${kind}:${id}`);
    for (const resource of resources) {
      const valid =
        resource.kind === 'auth-user' ||
        (resource.kind === 'users' && has('auth-user', resource.authUserId)) ||
        ((resource.kind === 'scenarios' || resource.kind === 'game_sessions') &&
          has('users', resource.createdBy)) ||
        ((resource.kind === 'session_participants' ||
          resource.kind === 'session_availability_time_blocks') &&
          has('game_sessions', resource.sessionId) &&
          has('users', resource.userId)) ||
        (resource.kind === 'session_links' &&
          has('game_sessions', resource.sessionId)) ||
        (resource.kind === 'tags' &&
          ((manifest.owner.caseId === 'shared-seed-suite' &&
            resource.name === sharedSeedFilterTagName(manifest.ownerTag)) ||
            (ISOLATED_PROJECTS.includes(manifest.owner.project) &&
              resource.name === scenarioCreateTagName(manifest.ownerTag)) ||
            (manifest.owner.project === 'integration' &&
              resource.name.startsWith(
                scenarioSearchTagName(manifest.ownerTag, ''),
              )))) ||
        (resource.kind === 'scenario_tags' &&
          has('scenarios', resource.scenarioId) &&
          has('tags', resource.tagId)) ||
        ((resource.kind === 'user_scenario_preferences' ||
          resource.kind === 'user_reviews') &&
          has('scenarios', resource.scenarioId) &&
          has('users', resource.userId)) ||
        (resource.kind === 'video_links' &&
          has('scenarios', resource.scenarioId) &&
          has('game_sessions', resource.sessionId) &&
          has('users', resource.createdBy)) ||
        (resource.kind === 'feedbacks' && has('users', resource.userId)) ||
        ((resource.kind === 'feedback_comments' ||
          resource.kind === 'feedback_votes') &&
          has('feedbacks', resource.feedbackId) &&
          has('users', resource.userId)) ||
        ((resource.kind === 'feedback_status_history' ||
          resource.kind === 'feedback_elements') &&
          has('feedbacks', resource.feedbackId)) ||
        (resource.kind === 'game_schedule_time_blocks' &&
          has('game_sessions', resource.sessionId) &&
          has('users', resource.createdBy)) ||
        (resource.kind === 'user_follows' &&
          has('users', resource.followerId) &&
          has('users', resource.followeeId)) ||
        (resource.kind === 'notifications' &&
          has('users', resource.recipientId));
      if (!valid)
        context.addIssue({
          code: 'custom',
          message: 'resourceの参照先は同じcaseの所有IDである必要があります。',
        });
    }
  });

type FixtureOwner = z.infer<typeof fixtureOwnerSchema>;
type FixtureActor = z.infer<typeof fixtureActorSchema>;
type FixtureResource = z.infer<typeof fixtureResourceSchema>;
type FixtureManifest = z.infer<typeof fixtureManifestSchema>;
type FixtureCleanup = z.infer<typeof fixtureCleanupSchema>;
export type {
  FixtureOwner,
  FixtureActor,
  FixtureResource,
  FixtureManifest,
  FixtureCleanup,
};
