import { isNil } from 'ramda';
import { z } from 'zod';

import { fixtureResourceKey, fixtureResourceSchema } from './fixtureSchema';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/db/types';
import type { FixtureCleanup, FixtureResource } from './fixtureSchema';

const row = z.record(z.string(), z.unknown());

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

/** UI・RPC・トリガーの生成行を、所有親の直下で観測する。所有userの確認とjournal保存は呼出元で行う。 */
export const collectFixtureChildren = async (
  client: SupabaseClient<Database>,
  parent: FixtureResource,
): Promise<{
  children: FixtureResource[];
  issues: FixtureCleanup['issues'];
}> => {
  const children: FixtureResource[] = [];
  const issues: FixtureCleanup['issues'] = [];
  if (
    parent.kind !== 'users' &&
    parent.kind !== 'game_sessions' &&
    parent.kind !== 'feedbacks'
  )
    return { children, issues };
  for (const { table, column } of SOURCES[parent.kind]) {
    const reference = { table, column };
    try {
      const result = await client.from(table).select('*').eq(column, parent.id);
      if (!isNil(result.error) || !Array.isArray(result.data)) {
        issues.push({
          code: 'OBSERVATION_FAILED',
          resource: fixtureResourceKey(parent),
          reference,
        });
        continue;
      }
      for (const raw of result.data) {
        const data = row.parse(raw);
        const parsed = fixtureResourceSchema.safeParse(toResource(table, data));
        if (!parsed.success || data[column] !== parent.id) {
          issues.push({
            code: 'OWNERSHIP_MISMATCH',
            resource: fixtureResourceKey(parent),
            reference,
          });
          continue;
        }
        children.push(parsed.data);
      }
    } catch {
      issues.push({
        code: 'OBSERVATION_FAILED',
        resource: fixtureResourceKey(parent),
        reference,
      });
    }
  }
  return { children, issues };
};
