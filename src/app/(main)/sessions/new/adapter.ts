import { addMinutes, min } from 'date-fns';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { SESSION_CREATE_FAILED_MESSAGE } from './schema';

import { userFacingError } from '@/lib/actionFailure';
import { THIRTY_MINUTES_MINUTES } from '@/lib/availability/timeBlockUtils';
import {
  TEMPLATE_MISSING_CODE,
  TEMPLATE_MISSING_MESSAGE,
} from '@/lib/channelTemplates/missingTemplate';
import { parseJstInput } from '@/lib/dateTime';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { Database, Json } from '@/db/types';
import type { CreateSessionInput } from './schema';

/**
 * 組み込み Omit は K extends keyof any のため存在しないキーでもエラーにならない。
 * StrictOmit は K extends keyof T に制約し、型再生成でキー名が変わった場合に
 * コンパイルエラーとして検知できるようにする。
 */
type StrictOmit<T, K extends keyof T> = Omit<T, K>;

/** Supabase gen types の RPC Args 型（NULL 非許容で生成される） */
type GeneratedArgs =
  Database['public']['Functions']['create_session_transaction']['Args'];

/** NULL を受け付けるパラメータのキー */
type NullableParamKeys =
  | 'p_scenario_id'
  | 'p_scheduled_at'
  | 'p_recruited_player_count'
  | 'p_tools';

/**
 * Supabase gen types は RPC パラメータの NULL 許容を生成しないため、
 * DB関数で実際に NULL を受け付けるパラメータを明示的にオーバーライドする。
 *
 * StrictOmit により、型再生成でパラメータ名が変更された場合は
 * NullableParamKeys の該当キーでコンパイルエラーが発生する。
 */
export type CreateSessionRpcArgs = StrictOmit<
  GeneratedArgs,
  NullableParamKeys
> & {
  p_scenario_id: string | null;
  p_scheduled_at: string | null;
  p_recruited_player_count: number | null;
  p_tools: string | null;
};

/**
 * セッション作成結果の型
 */
export type CreateSessionResult = {
  gameSessionId: string;
  sessionName: string;
  sessionPhase: string;
  scenarioId: string | null;
  scheduledAt: string | null;
  recruitedPlayerCount: number | null;
  tools: string | null;
  isBeginnerFriendly: boolean;
  visibility: string;
};

/**
 * エラーメッセージ定数
 */
const ERROR_MESSAGES = {
  USER_NOT_FOUND: 'ユーザーが見つかりません',
  SESSION_NOT_FOUND: 'セッションが見つかりません',
  CREATE_FAILED: SESSION_CREATE_FAILED_MESSAGE,
  NO_PERMISSION: 'この操作を行う権限がありません',
} as const;

/**
 * セッションを作成する
 */
export const createSession = async (
  input: CreateSessionInput,
  userId: string,
): Promise<Result<CreateSessionResult>> => {
  try {
    const supabase = await createDbClient();

    // ユーザー存在確認（ユーザーフレンドリーなエラーメッセージ提供）
    // DB関数側では auth.uid() との所有権照合を行うが、
    // service_role クライアントではスキップされるため、
    // アプリ層での存在確認も併用する
    const { data: user } = await supabase
      .from('users')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (isNil(user)) {
      return err(new Error(ERROR_MESSAGES.USER_NOT_FOUND));
    }

    const gameSessionId = ulid();

    const confirmedCandidates = (input.scheduleCandidates ?? []).filter(
      (candidate) => candidate.from.trim() !== '',
    );
    const representativeScheduledAt =
      confirmedCandidates.length > 0
        ? min(confirmedCandidates.map(({ from }) => parseJstInput(from)))
        : input.scheduledAt
          ? parseJstInput(input.scheduledAt)
          : null;

    const initialAvailabilityTimeBlockPayload = confirmedCandidates.map(
      (candidate) => {
        const startAt = parseJstInput(candidate.from);
        const endAt =
          candidate.to && candidate.to.trim() !== ''
            ? parseJstInput(candidate.to)
            : addMinutes(startAt, THIRTY_MINUTES_MINUTES);

        return {
          availabilityTimeBlockId: ulid(),
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
        };
      },
    );

    const rpcArgs: CreateSessionRpcArgs = {
      p_game_session_id: gameSessionId,
      p_user_id: userId,
      p_session_name: input.sessionName,
      p_session_description: input.sessionDescription,
      p_scenario_id: input.scenarioId ?? null,
      p_scheduled_at: representativeScheduledAt?.toISOString() ?? null,
      p_recruited_player_count: input.recruitedPlayerCount ?? null,
      p_tools: input.tools ?? null,
      p_is_beginner_friendly: input.isBeginnerFriendly,
      p_visibility: input.visibility,
      p_creator_participant_type: input.creatorParticipantType,
      // JSONB パラメータは Supabase 生成型の Json と構造的に互換だが
      // TypeScript の index signature 推論が通らないため型アサーション
      p_initial_availability_time_blocks:
        initialAvailabilityTimeBlockPayload as unknown as Json,
      p_invited_members: (input.invitedMembers ?? []) as unknown as Json,
      p_channel_template: input.channelTemplateId,
    };

    const { data: createdSessions, error: createError } = await supabase.rpc(
      'create_session_transaction',
      rpcArgs as Database['public']['Functions']['create_session_transaction']['Args'],
    );

    if (createError?.code === TEMPLATE_MISSING_CODE) {
      return err(userFacingError(TEMPLATE_MISSING_MESSAGE));
    }
    if (createError || !createdSessions || createdSessions.length === 0) {
      return err(
        new Error(createError?.message ?? ERROR_MESSAGES.CREATE_FAILED),
      );
    }

    const firstSession = createdSessions[0];
    if (isNil(firstSession)) {
      return err(new Error(ERROR_MESSAGES.CREATE_FAILED));
    }

    const session = camelCaseKeys(firstSession);

    return ok({
      gameSessionId: session.gameSessionId,
      sessionName: session.sessionName,
      sessionPhase: session.sessionPhase,
      // DB関数の RETURNS TABLE は non-null で宣言されるが、
      // 実データはカラムの nullable に従うためワイドニング
      scenarioId: session.scenarioId as string | null,
      scheduledAt: session.scheduledAt as string | null,
      recruitedPlayerCount: session.recruitedPlayerCount as number | null,
      tools: session.tools as string | null,
      isBeginnerFriendly: session.isBeginnerFriendly,
      visibility: session.visibility,
    });
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error(ERROR_MESSAGES.CREATE_FAILED),
    );
  }
};
