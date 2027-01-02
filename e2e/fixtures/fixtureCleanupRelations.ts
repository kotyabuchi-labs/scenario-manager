import { readRowsIn } from './fixtureRows';
import { fixtureResourceKey } from './fixtureSchema';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/db/types';
import type { FixtureCleanup, FixtureResource } from './fixtureSchema';

type Table = keyof Database['public']['Tables'];
type Parent = 'users' | 'scenarios' | 'game_sessions' | 'feedbacks' | 'tags';
type Reference = {
  [Name in Table]: {
    parent: Parent;
    table: Name;
    column: keyof Database['public']['Tables'][Name]['Row'] & string;
  };
}[Table];

// 固定catalogの全incoming FK。CASCADE/SET NULLだけでなくRESTRICTも同じ境界で確認する。
export const FIXTURE_PARENT_REFERENCES = [
  { parent: 'feedbacks', table: 'feedback_comments', column: 'feedback_id' },
  {
    parent: 'feedbacks',
    table: 'feedback_status_history',
    column: 'feedback_id',
  },
  { parent: 'feedbacks', table: 'feedback_votes', column: 'feedback_id' },
  { parent: 'feedbacks', table: 'feedback_elements', column: 'feedback_id' },
  { parent: 'users', table: 'feedback_comments', column: 'user_id' },
  { parent: 'users', table: 'feedback_deletions', column: 'author_id' },
  { parent: 'users', table: 'feedback_deletions', column: 'deleted_by' },
  { parent: 'users', table: 'feedback_status_history', column: 'changed_by' },
  { parent: 'users', table: 'feedback_votes', column: 'user_id' },
  { parent: 'users', table: 'feedbacks', column: 'user_id' },
  { parent: 'users', table: 'game_schedule_time_blocks', column: 'created_by' },
  { parent: 'users', table: 'game_sessions', column: 'created_by_id' },
  { parent: 'users', table: 'game_sessions', column: 'keeper_id' },
  { parent: 'users', table: 'game_sessions', column: 'organizer_id' },
  {
    parent: 'users',
    table: 'discord_channel_templates',
    column: 'owner_user_id',
  },
  { parent: 'users', table: 'notification_opt_outs', column: 'user_id' },
  { parent: 'users', table: 'push_subscriptions', column: 'user_id' },
  { parent: 'users', table: 'push_deliveries', column: 'user_id' },
  { parent: 'users', table: 'user_follows', column: 'follower_id' },
  { parent: 'users', table: 'user_follows', column: 'followee_id' },
  { parent: 'users', table: 'notifications', column: 'recipient_id' },
  { parent: 'users', table: 'notifications', column: 'actor_id' },
  { parent: 'game_sessions', table: 'notifications', column: 'session_id' },
  { parent: 'feedbacks', table: 'notifications', column: 'feedback_id' },
  { parent: 'users', table: 'scenarios', column: 'created_by_id' },
  {
    parent: 'users',
    table: 'session_availability_time_blocks',
    column: 'user_id',
  },
  { parent: 'users', table: 'session_participants', column: 'user_id' },
  { parent: 'users', table: 'user_reviews', column: 'user_id' },
  { parent: 'users', table: 'user_scenario_preferences', column: 'user_id' },
  { parent: 'users', table: 'video_links', column: 'created_by_id' },
  { parent: 'scenarios', table: 'game_sessions', column: 'scenario_id' },
  { parent: 'scenarios', table: 'scenario_tags', column: 'scenario_id' },
  { parent: 'tags', table: 'scenario_tags', column: 'tag_id' },
  { parent: 'scenarios', table: 'user_reviews', column: 'scenario_id' },
  {
    parent: 'scenarios',
    table: 'user_scenario_preferences',
    column: 'scenario_id',
  },
  { parent: 'scenarios', table: 'video_links', column: 'scenario_id' },
  {
    parent: 'game_sessions',
    table: 'game_schedule_time_blocks',
    column: 'session_id',
  },
  {
    parent: 'game_sessions',
    table: 'session_availability_time_blocks',
    column: 'session_id',
  },
  {
    parent: 'game_sessions',
    table: 'session_channel_templates',
    column: 'session_id',
  },
  {
    parent: 'game_sessions',
    table: 'session_discord_channels',
    column: 'session_id',
  },
  { parent: 'game_sessions', table: 'session_links', column: 'session_id' },
  {
    parent: 'game_sessions',
    table: 'session_participants',
    column: 'session_id',
  },
  { parent: 'game_sessions', table: 'user_reviews', column: 'session_id' },
  {
    parent: 'game_sessions',
    table: 'user_scenario_preferences',
    column: 'session_id',
  },
  { parent: 'game_sessions', table: 'video_links', column: 'session_id' },
] satisfies Reference[];

/**
 * 記録外の子をcascade削除・SET NULL更新しないよう、親IDの参照不在を直前に確認する。
 * 参照する列ごとに、同じ種類の親をまとめて1回で読む。
 */
export const inspectFixtureReferences = async (
  client: SupabaseClient<Database>,
  resources: readonly FixtureResource[],
): Promise<FixtureCleanup['issues']> => {
  const observations = await Promise.all(
    FIXTURE_PARENT_REFERENCES.map(
      async ({ parent, table, column }): Promise<FixtureCleanup['issues']> => {
        const parents = resources.filter(
          (resource): resource is Extract<FixtureResource, { kind: Parent }> =>
            resource.kind === parent,
        );
        if (parents.length === 0) return [];
        // 診断には固定FK一覧のtable/columnだけを持ち、取得した行やエラー値を含めない。
        const issue = (
          code: FixtureCleanup['issues'][number]['code'],
          resource: FixtureResource,
        ) => ({
          code,
          resource: fixtureResourceKey(resource),
          reference: { table, column },
        });
        try {
          const rows = await readRowsIn(
            client,
            table,
            column,
            parents.map(({ id }) => id),
          );
          const referenced = new Set(rows.map((row) => row[column]));
          return parents.flatMap((resource) =>
            referenced.has(resource.id)
              ? [issue('REFERENCE_REMAINS', resource)]
              : [],
          );
        } catch {
          return parents.map((resource) =>
            issue('OBSERVATION_FAILED', resource),
          );
        }
      },
    ),
  );
  return observations.flat();
};
