import { createClient } from '@supabase/supabase-js';
import { isNil } from 'ramda';

import { assertFixtureConnection } from '../../scripts/e2e/environmentCredentials';
import { collectFixtureChildren } from './fixtureChildren';
import { inspectFixtureReferences } from './fixtureCleanupRelations';
import { fixtureOwnerTag } from './fixtureManifest';
import { readRowsIn } from './fixtureRows';
import {
  fixtureCleanupSchema,
  fixtureManifestSchema,
  fixtureResourceKey,
} from './fixtureSchema';

import { isDeepStrictEqual } from 'node:util';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { FixtureConnection } from '../../scripts/e2e/environmentCredentials';
import type { Database } from '../../src/db/types';
import type { FixtureJournal } from './fixtureManifest';
import type { FixtureCleanup, FixtureResource } from './fixtureSchema';

type RowResource = Exclude<FixtureResource, { kind: 'auth-user' }>;
/**
 * FKの子から順に消す段。同じ段の種類どうしは親子でないので、並行して消せる。
 * 所有者を照合するときは、逆の順（親が先）にたどる。
 */
const DELETE_STAGES: FixtureResource['kind'][][] = [
  [
    'user_follows',
    'notifications',
    'feedback_comments',
    'feedback_votes',
    'feedback_elements',
    'feedback_status_history',
    'session_links',
    'game_schedule_time_blocks',
    'session_availability_time_blocks',
    'session_participants',
    'user_reviews',
    'video_links',
    'user_scenario_preferences',
    'scenario_tags',
  ],
  ['feedbacks', 'game_sessions'],
  ['scenarios'],
  ['tags', 'users'],
  ['auth-user'],
];
const ORDER = DELETE_STAGES.flat();

const primaryKey = (resource: RowResource): Record<string, string> => {
  switch (resource.kind) {
    case 'users':
      return { user_id: resource.id };
    case 'scenarios':
      return { scenario_id: resource.id };
    case 'tags':
      return { tag_id: resource.id };
    case 'scenario_tags':
      return { scenario_id: resource.scenarioId, tag_id: resource.tagId };
    case 'feedbacks':
      return { feedback_id: resource.id };
    case 'feedback_comments':
      return { comment_id: resource.id };
    case 'feedback_votes':
      return { feedback_id: resource.feedbackId, user_id: resource.userId };
    case 'feedback_elements':
      return { feedback_id: resource.feedbackId };
    case 'feedback_status_history':
      return {
        feedback_id: resource.feedbackId,
        changed_at: resource.changedAt,
      };
    case 'game_sessions':
      return { game_session_id: resource.id };
    case 'session_participants':
      return { session_id: resource.sessionId, user_id: resource.userId };
    case 'user_scenario_preferences':
      return { scenario_id: resource.scenarioId, user_id: resource.userId };
    case 'user_reviews':
      return { user_review_id: resource.id };
    case 'video_links':
      return { video_link_id: resource.id };
    case 'session_links':
      return { link_id: resource.id };
    case 'session_availability_time_blocks':
      return { availability_time_block_id: resource.id };
    case 'game_schedule_time_blocks':
      return { game_schedule_time_block_id: resource.id };
    case 'user_follows':
      return {
        follower_id: resource.followerId,
        followee_id: resource.followeeId,
      };
    case 'notifications':
      return { notification_id: resource.id };
  }
};
const identity = (resource: RowResource): Record<string, string> => {
  const key = primaryKey(resource);
  switch (resource.kind) {
    case 'users':
      return { ...key, auth_user_id: resource.authUserId };
    case 'scenarios':
    case 'game_sessions':
      return { ...key, created_by_id: resource.createdBy };
    case 'tags':
      return { ...key, name: resource.name };
    case 'scenario_tags':
    case 'session_participants':
    case 'feedback_votes':
    case 'feedback_elements':
    case 'feedback_status_history':
    case 'user_scenario_preferences':
    case 'user_follows':
      return key;
    case 'feedbacks':
      return { ...key, user_id: resource.userId };
    case 'feedback_comments':
      return {
        ...key,
        feedback_id: resource.feedbackId,
        user_id: resource.userId,
      };
    case 'user_reviews':
      return {
        ...key,
        scenario_id: resource.scenarioId,
        user_id: resource.userId,
      };
    case 'video_links':
      return {
        ...key,
        scenario_id: resource.scenarioId,
        session_id: resource.sessionId,
        created_by_id: resource.createdBy,
      };
    case 'session_links':
      return { ...key, session_id: resource.sessionId };
    case 'session_availability_time_blocks':
      return {
        ...key,
        session_id: resource.sessionId,
        user_id: resource.userId,
      };
    case 'game_schedule_time_blocks':
      return {
        ...key,
        session_id: resource.sessionId,
        created_by: resource.createdBy,
      };
    case 'notifications':
      return { ...key, recipient_id: resource.recipientId };
  }
};
const dependencies = (resource: FixtureResource): string[] => {
  switch (resource.kind) {
    case 'auth-user':
    case 'tags':
      return [];
    case 'scenario_tags':
      return [`scenarios:${resource.scenarioId}`, `tags:${resource.tagId}`];
    case 'user_scenario_preferences':
    case 'user_reviews':
      return [`scenarios:${resource.scenarioId}`, `users:${resource.userId}`];
    case 'video_links':
      return [
        `scenarios:${resource.scenarioId}`,
        `game_sessions:${resource.sessionId}`,
        `users:${resource.createdBy}`,
      ];
    case 'users':
      return [`auth-user:${resource.authUserId}`];
    case 'feedbacks':
      return [`users:${resource.userId}`];
    case 'feedback_comments':
    case 'feedback_votes':
      return [`feedbacks:${resource.feedbackId}`, `users:${resource.userId}`];
    // 履歴はフィードバックのもの。変えた人は別caseの運営でもよい。
    case 'feedback_status_history':
    case 'feedback_elements':
      return [`feedbacks:${resource.feedbackId}`];
    case 'scenarios':
    case 'game_sessions':
      return [`users:${resource.createdBy}`];
    case 'session_links':
      return [`game_sessions:${resource.sessionId}`];
    case 'session_participants':
    case 'session_availability_time_blocks':
      return [
        `game_sessions:${resource.sessionId}`,
        `users:${resource.userId}`,
      ];
    case 'game_schedule_time_blocks':
      return [
        `game_sessions:${resource.sessionId}`,
        `users:${resource.createdBy}`,
      ];
    case 'user_follows':
      return [`users:${resource.followerId}`, `users:${resource.followeeId}`];
    case 'notifications':
      return [`users:${resource.recipientId}`];
  }
};

type Observation = 'absent' | 'owned' | 'mismatch' | 'unknown';

const observeAuthUser = async (
  client: SupabaseClient<Database>,
  id: string,
  ownerTag: string,
): Promise<Observation> => {
  const { data, error } = await client.auth.admin.getUserById(id);
  if (!isNil(error))
    return error.code === 'user_not_found' ? 'absent' : 'unknown';
  if (isNil(data.user)) return 'unknown';
  return data.user.id === id &&
    data.user.app_metadata.e2e_fixture_owner === ownerTag
    ? 'owned'
    : 'mismatch';
};

const matches = (
  row: Record<string, unknown>,
  expected: Record<string, string>,
) => Object.entries(expected).every(([key, value]) => row[key] === value);

/** 退会した利用者は行が残り、認証の番号だけが外れる。caseごとに作った主キーが一致すれば自分の行とみなす。 */
const deleteRow = (client: SupabaseClient<Database>, resource: RowResource) => {
  const query = client.from(resource.kind).delete();
  return resource.kind === 'users'
    ? query
        .match(primaryKey(resource))
        .or(`auth_user_id.eq.${resource.authUserId},withdrawn_at.not.is.null`)
    : query.match(identity(resource));
};

/** 同じ表の行を、主キーの最初の列でまとめて1回で読み、1件ずつ主キーと所有者を照合する。 */
const observeRows = async (
  client: SupabaseClient<Database>,
  resources: readonly RowResource[],
): Promise<Observation[]> => {
  const keys = resources.map(primaryKey);
  const [first] = resources;
  const column = Object.keys(keys[0] ?? {})[0];
  if (isNil(first) || isNil(column)) return [];
  const rows = await readRowsIn(
    client,
    first.kind,
    column,
    keys.flatMap((key) => key[column] ?? []),
  );
  return resources.map((resource, index) => {
    const actual = rows.find((row) => matches(row, keys[index] ?? {}));
    if (isNil(actual)) return 'absent';
    return matches(actual, identity(resource)) ||
      (resource.kind === 'users' && !isNil(actual.withdrawn_at))
      ? 'owned'
      : 'mismatch';
  });
};

/** 予定IDも観測するが、作成identityを照合できない行は削除しない。種類ごとに並行して読む。 */
const observe = async (
  client: SupabaseClient<Database>,
  resources: readonly FixtureResource[],
  ownerTag: string,
): Promise<Map<string, Observation>> => {
  const settled = await Promise.all(
    ORDER.map(async (kind) => {
      const targets = resources.filter((resource) => resource.kind === kind);
      const rows = targets.filter(
        (resource): resource is RowResource => resource.kind !== 'auth-user',
      );
      const states = await (kind === 'auth-user'
        ? Promise.all(
            targets.flatMap((resource) =>
              resource.kind === 'auth-user'
                ? [observeAuthUser(client, resource.id, ownerTag)]
                : [],
            ),
          )
        : observeRows(client, rows)
      ).catch(() => targets.map((): Observation => 'unknown'));
      return targets.map(
        (resource, index) =>
          [fixtureResourceKey(resource), states[index] ?? 'unknown'] as const,
      );
    }),
  );
  return new Map(settled.flat());
};

/** 観測した所有者と今も一致する行だけを、1件ずつexact IDで消す。 */
const remove = async (
  client: SupabaseClient<Database>,
  resource: FixtureResource,
) => {
  try {
    const { error } = await (resource.kind === 'auth-user'
      ? client.auth.admin.deleteUser(resource.id)
      : deleteRow(client, resource));
    return isNil(error);
  } catch {
    return false;
  }
};

/** 所有接続を再検証し、exact IDと所有関係だけでFKの子から削除する。 */
export const cleanupFixture = async (
  connection: FixtureConnection,
  journal: FixtureJournal,
): Promise<FixtureCleanup> => {
  await assertFixtureConnection(connection);
  const manifest = fixtureManifestSchema.parse(journal.snapshot());
  if (
    !isDeepStrictEqual(manifest.owner.lease, connection.lease) ||
    manifest.ownerTag !== fixtureOwnerTag(manifest.owner) ||
    manifest.ownerTag !== journal.ownerTag
  )
    throw new Error('fixture journalと接続の所有者が一致しません。');
  const client = createClient<Database>(
    connection.manifest.apiUrl,
    connection.serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
  const issues: FixtureCleanup['issues'] = [];
  const denied = new Set<string>();
  const known = new Map(
    manifest.resources.map((entry) => [
      fixtureResourceKey(entry.resource),
      entry.resource,
    ]),
  );
  const removed = new Set(
    manifest.resources
      .filter((entry) => entry.status === 'removed')
      .map((entry) => fixtureResourceKey(entry.resource)),
  );
  const pending = new Set(
    manifest.resources
      .filter((entry) => entry.status !== 'removed')
      .map((entry) => fixtureResourceKey(entry.resource)),
  );
  const protect = (resource: FixtureResource): void => {
    denied.add(fixtureResourceKey(resource));
    for (const key of dependencies(resource)) {
      const parent = known.get(key);
      if (!isNil(parent) && !denied.has(key)) protect(parent);
    }
  };
  const issue = (
    code: FixtureCleanup['issues'][number]['code'],
    resource: string,
    reference?: FixtureCleanup['issues'][number]['reference'],
  ) => {
    issues.push({ code, resource, ...(isNil(reference) ? {} : { reference }) });
    const found = known.get(resource);
    if (!isNil(found) && code !== 'JOURNAL_SAVE_FAILED') protect(found);
  };
  // 先に親identityを確認し、別ownerへ差し替わった親に属する行を保護する。
  const initial = await observe(client, [...known.values()], manifest.ownerTag);
  for (const resource of [...known.values()].sort(
    (a, b) => ORDER.indexOf(b.kind) - ORDER.indexOf(a.kind),
  )) {
    const key = fixtureResourceKey(resource);
    if (dependencies(resource).some((parent) => denied.has(parent))) {
      denied.add(key);
      issue('OWNERSHIP_MISMATCH', key);
      continue;
    }
    const observed = initial.get(key) ?? 'unknown';
    if (observed === 'unknown') {
      denied.add(key);
      issue('OBSERVATION_FAILED', key);
    } else if (observed !== 'absent' && removed.has(key)) {
      // 削除済みIDの再利用は同じownerでも自動承認せず、残留として保護する。
      pending.add(key);
      issue('RESOURCE_REAPPEARED', key);
    } else if (observed === 'mismatch') {
      denied.add(key);
      issue('OWNERSHIP_MISMATCH', key);
    }
  }
  // UI/RPC生成の子は同caseの親・userを照合し、journal保存後だけ削除対象へ加える。
  // 見つけた子の子（投稿に付いた要素など）は、次の周でまとめてたどる。
  let parents = [...known.values()];
  while (parents.length > 0) {
    const discovered = await collectFixtureChildren(
      client,
      parents.filter((resource) => !denied.has(fixtureResourceKey(resource))),
    );
    const found: FixtureResource[] = [];
    for (const resource of parents) {
      const entry = discovered.get(fixtureResourceKey(resource));
      if (isNil(entry) || denied.has(fixtureResourceKey(resource))) continue;
      if (entry.issues.length > 0) {
        for (const failure of entry.issues)
          issue(failure.code, failure.resource, failure.reference);
        protect(resource);
        continue;
      }
      for (const child of entry.children) {
        const key = fixtureResourceKey(child);
        if (
          dependencies(child).some(
            (parent) =>
              !known.has(parent) || denied.has(parent) || removed.has(parent),
          )
        ) {
          issue('OWNERSHIP_MISMATCH', key);
          protect(resource);
          continue;
        }
        const old = known.get(key);
        if (!isNil(old)) {
          if (!isDeepStrictEqual(old, child)) {
            denied.add(key);
            issue('OWNERSHIP_MISMATCH', key);
          }
          continue;
        }
        try {
          await journal.reserve(child);
          known.set(key, child);
          pending.add(key);
          found.push(child);
          await journal.record(child);
        } catch {
          issue('JOURNAL_SAVE_FAILED', key);
          if (!known.has(key)) protect(resource);
        }
      }
    }
    parents = found;
  }
  for (const kinds of DELETE_STAGES) {
    const targets = [...known.values()]
      .filter((resource) => {
        const key = fixtureResourceKey(resource);
        return (
          kinds.includes(resource.kind) && pending.has(key) && !denied.has(key)
        );
      })
      .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    if (targets.length === 0) continue;
    try {
      await assertFixtureConnection(connection);
    } catch {
      for (const resource of targets)
        issue('OBSERVATION_FAILED', fixtureResourceKey(resource));
      continue;
    }
    const [states, references] = await Promise.all([
      observe(client, targets, manifest.ownerTag),
      inspectFixtureReferences(client, targets),
    ]);
    const gone: FixtureResource[] = [];
    const deletable = targets.filter((resource) => {
      const key = fixtureResourceKey(resource);
      const state = states.get(key) ?? 'unknown';
      if (state === 'absent') gone.push(resource);
      if (state === 'mismatch') issue('OWNERSHIP_MISMATCH', key);
      if (state === 'unknown') issue('OBSERVATION_FAILED', key);
      if (state !== 'owned') return false;
      const remains = references.filter((failure) => failure.resource === key);
      for (const failure of remains)
        issue(failure.code, failure.resource, failure.reference);
      return remains.length === 0;
    });
    const results = await Promise.all(
      deletable.map((resource) => remove(client, resource)),
    );
    // 成功の応答だけでは消えたとみなさず、消したはずの行を読み直す。
    const after = await observe(client, deletable, manifest.ownerTag);
    for (const [index, resource] of deletable.entries()) {
      const key = fixtureResourceKey(resource);
      if (results[index] === true && after.get(key) === 'absent')
        gone.push(resource);
      else issue('DELETE_FAILED', key);
    }
    if (gone.length === 0) continue;
    for (const resource of gone) pending.delete(fixtureResourceKey(resource));
    try {
      await journal.removed(...gone);
    } catch {
      for (const resource of gone)
        issue('JOURNAL_SAVE_FAILED', fixtureResourceKey(resource));
    }
  }
  let result = fixtureCleanupSchema.parse({
    status:
      pending.size === 0 && issues.length === 0 ? 'complete' : 'incomplete',
    remaining: [...pending].flatMap((key) => {
      const value = known.get(key);
      return isNil(value) ? [] : [value];
    }),
    issues,
  });
  try {
    await journal.finishCleanup(result);
  } catch {
    result = {
      ...result,
      status: 'incomplete',
      issues: [
        ...result.issues,
        { code: 'JOURNAL_SAVE_FAILED', resource: 'manifest' },
      ],
    };
  }
  return result;
};
