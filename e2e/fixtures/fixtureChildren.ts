import { isNil } from 'ramda';

import { readRowsIn } from './fixtureRows';
import { fixtureResourceKey, fixtureResourceSchema } from './fixtureSchema';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/db/types';
import type { FixtureCleanup, FixtureResource } from './fixtureSchema';

type ChildTable =
  | 'feedbacks'
  | 'game_schedule_time_blocks'
  | 'session_availability_time_blocks'
  | 'feedback_comments'
  | 'feedback_votes'
  | 'feedback_elements'
  | 'feedback_status_history'
  | 'notifications'
  | 'user_follows';
type ChildSource = { table: ChildTable; column: string };

/** 親の種類ごとに、UI・RPC・トリガーが親の下に作る行の表と、親を指す列。 */
const SOURCES: Record<'users' | 'game_sessions' | 'feedbacks', ChildSource[]> =
  {
    users: [
      // 投稿の ID は Server Action が決めるので、事前に予約できない。
      { table: 'feedbacks', column: 'user_id' },
      { table: 'notifications', column: 'recipient_id' },
      { table: 'notifications', column: 'actor_id' },
      { table: 'feedback_status_history', column: 'changed_by' },
      { table: 'user_follows', column: 'follower_id' },
      { table: 'user_follows', column: 'followee_id' },
    ],
    game_sessions: [
      { table: 'game_schedule_time_blocks', column: 'session_id' },
      { table: 'session_availability_time_blocks', column: 'session_id' },
      { table: 'notifications', column: 'session_id' },
    ],
    feedbacks: [
      { table: 'feedback_comments', column: 'feedback_id' },
      { table: 'feedback_votes', column: 'feedback_id' },
      { table: 'feedback_elements', column: 'feedback_id' },
      { table: 'feedback_status_history', column: 'feedback_id' },
      { table: 'notifications', column: 'feedback_id' },
    ],
  };

const toResource = (table: ChildTable, data: Record<string, unknown>) => {
  switch (table) {
    case 'feedbacks':
      return { kind: table, id: data.feedback_id, userId: data.user_id };
    case 'game_schedule_time_blocks':
      return {
        kind: table,
        id: data.game_schedule_time_block_id,
        sessionId: data.session_id,
        createdBy: data.created_by,
      };
    case 'session_availability_time_blocks':
      return {
        kind: table,
        id: data.availability_time_block_id,
        sessionId: data.session_id,
        userId: data.user_id,
      };
    case 'feedback_comments':
      return {
        kind: table,
        id: data.comment_id,
        feedbackId: data.feedback_id,
        userId: data.user_id,
      };
    case 'feedback_votes':
      return {
        kind: table,
        feedbackId: data.feedback_id,
        userId: data.user_id,
      };
    case 'feedback_elements':
      return { kind: table, feedbackId: data.feedback_id };
    case 'feedback_status_history':
      return {
        kind: table,
        feedbackId: data.feedback_id,
        changedAt: data.changed_at,
        changedBy: data.changed_by,
      };
    case 'user_follows':
      return {
        kind: table,
        followerId: data.follower_id,
        followeeId: data.followee_id,
      };
    case 'notifications':
      return {
        kind: table,
        id: data.notification_id,
        recipientId: data.recipient_id,
        actorId: data.actor_id,
      };
  }
};

type ParentKind = keyof typeof SOURCES;
type Discovery = {
  children: FixtureResource[];
  issues: FixtureCleanup['issues'];
};

const isParent = (
  resource: FixtureResource,
): resource is Extract<FixtureResource, { kind: ParentKind }> =>
  Object.hasOwn(SOURCES, resource.kind);

/**
 * UI・RPC・トリガーの生成行を、所有親の直下で観測し、親のkeyごとに返す。
 * 表と列ごとに、同じ種類の親をまとめて1回で読む。所有userの確認とjournal保存は呼出元で行う。
 */
export const collectFixtureChildren = async (
  client: SupabaseClient<Database>,
  resources: readonly FixtureResource[],
): Promise<Map<string, Discovery>> => {
  const parents = resources.filter(isParent);
  const found = new Map<string, Discovery>(
    parents.map((parent) => [
      fixtureResourceKey(parent),
      { children: [], issues: [] },
    ]),
  );
  const sources = Object.entries(SOURCES).flatMap(([kind, tables]) => {
    const targets = parents.filter((parent) => parent.kind === kind);
    return targets.length === 0
      ? []
      : tables.map((source) => ({ ...source, targets }));
  });
  const observed = await Promise.all(
    sources.map(async (source) => {
      try {
        const rows = await readRowsIn(
          client,
          source.table,
          source.column,
          source.targets.map(({ id }) => id),
        );
        return { ...source, rows };
      } catch {
        return { ...source, rows: null };
      }
    }),
  );
  for (const { table, column, targets, rows } of observed)
    for (const parent of targets) {
      const resource = fixtureResourceKey(parent);
      const entry = found.get(resource);
      if (isNil(entry)) continue;
      const reference = { table, column };
      if (isNil(rows)) {
        entry.issues.push({ code: 'OBSERVATION_FAILED', resource, reference });
        continue;
      }
      for (const row of rows.filter((value) => value[column] === parent.id)) {
        const parsed = fixtureResourceSchema.safeParse(toResource(table, row));
        if (parsed.success) entry.children.push(parsed.data);
        else
          entry.issues.push({
            code: 'OWNERSHIP_MISMATCH',
            resource,
            reference,
          });
      }
    }
  return found;
};
