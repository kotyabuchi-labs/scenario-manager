import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { createIntegrationAdminClient } from './integrationFixture';
import { withSessions } from './sessionsIntegration';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/db/types';
import type { RelatedSessionSeed } from '../../../e2e/fixtures/scenarioSearch';
import type { Actor } from './sessionsIntegration';

/** 退会の統合テストが呼ぶ DB の関数の、台帳の入口。 */
export const WITHDRAWAL_RPC = {
  sessions: 'rpc:get_withdrawal_sessions',
  withdraw: 'rpc:withdraw_current_user',
  find: 'rpc:find_withdrawal',
} as const;

/** 本人の JWT で退会する。cancelled は、確認で見せた「中止になるセッション」。 */
export const withdraw = (
  { client }: { client: SupabaseClient<Database> },
  cancelled: readonly string[] = [],
  withdrawalId = ulid(),
) =>
  client.rpc('withdraw_current_user', {
    p_withdrawal_id: withdrawalId,
    p_cancelled_session_ids: [...cancelled],
  });

/** 退会で作成者が移ったセッションを元に戻し、fixture の後始末が自分の行と見分けられるようにする。 */
const restoreCreator = async (
  sessionIds: readonly string[],
  creatorId: string,
) => {
  const { error } = await createIntegrationAdminClient()
    .from('game_sessions')
    .update({ created_by_id: creatorId })
    .in('game_session_id', sessionIds)
    .neq('created_by_id', creatorId);
  if (!isNil(error)) throw new Error('セッションの作成者を戻せませんでした。');
};

type SessionsArguments = Parameters<typeof withSessions>;

/** 1つのシナリオに並べたセッションを作り、actor が退会する統合テストとして流す。 */
export const withWithdrawalSessions = (
  context: SessionsArguments[0],
  actor: Actor,
  sessions: readonly RelatedSessionSeed[],
  operation: SessionsArguments[3],
) =>
  withSessions(context, actor, sessions, async (fixture, evidence) => {
    try {
      await operation(fixture, evidence);
    } finally {
      await restoreCreator(
        [...fixture.search.sessionIdByName.values()],
        fixture.actors['creator-only'].identity.appUserId,
      );
    }
  });

type RowsResponse<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

const rowsOf = async <T>(query: RowsResponse<T>) => {
  const { data, error } = await query;
  if (!isNil(error) || isNil(data))
    throw new Error('退会の前後の行を読めませんでした。');
  return data;
};

/** 退会で変わる表の行を、RLS と列の権限を通さずに全部読む。変わらないことを前後で比べるために使う。 */
export const readWithdrawalRows = async (
  userIds: readonly string[],
  sessionIds: readonly string[],
) => {
  const admin = createIntegrationAdminClient();
  const users = [...userIds];
  const sessions = [...sessionIds];
  return {
    users: await rowsOf(
      admin.from('users').select('*').in('user_id', users).order('user_id'),
    ),
    sessions: {
      gameSessions: await rowsOf(
        admin
          .from('game_sessions')
          .select('*')
          .in('game_session_id', sessions)
          .order('game_session_id'),
      ),
      participants: await rowsOf(
        admin
          .from('session_participants')
          .select('*')
          .in('session_id', sessions)
          .order('session_id')
          .order('user_id'),
      ),
      availabilities: await rowsOf(
        admin
          .from('session_availability_time_blocks')
          .select('*')
          .in('session_id', sessions)
          .order('availability_time_block_id'),
      ),
    },
    /** 退会で行ごと消える、本人の記録 */
    records: {
      notifications: await rowsOf(
        admin
          .from('notifications')
          .select('*')
          .in('recipient_id', users)
          .order('notification_id'),
      ),
      preferences: await rowsOf(
        admin
          .from('user_scenario_preferences')
          .select('*')
          .in('user_id', users)
          .order('user_id'),
      ),
      votes: await rowsOf(
        admin.from('feedback_votes').select('*').in('user_id', users),
      ),
      followees: await rowsOf(
        admin.from('user_follows').select('*').in('follower_id', users),
      ),
      followers: await rowsOf(
        admin.from('user_follows').select('*').in('followee_id', users),
      ),
      optOuts: await rowsOf(
        admin.from('notification_opt_outs').select('*').in('user_id', users),
      ),
      pushSubscriptions: await rowsOf(
        admin.from('push_subscriptions').select('*').in('user_id', users),
      ),
      pushDeliveries: await rowsOf(
        admin.from('push_deliveries').select('*').in('user_id', users),
      ),
      templates: await rowsOf(
        admin
          .from('discord_channel_templates')
          .select('*')
          .in('owner_user_id', users),
      ),
    },
  };
};

/** セッションの通知を、受け手と種類だけで読む。 */
export const readSessionNotices = async (sessionId: string) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('notifications')
    .select('recipient_id, actor_id, type')
    .eq('session_id', sessionId)
    .order('recipient_id');
  if (!isNil(error)) throw error;
  return data;
};
