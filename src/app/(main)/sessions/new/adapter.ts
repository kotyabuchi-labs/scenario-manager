import { addMinutes, min } from 'date-fns';
import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { SESSION_CREATE_FAILED_MESSAGE } from './schema';

import { isUniqueViolation } from '@/db/helpers';
import { idTakenError, userFacingError } from '@/lib/actionFailure';
import { THIRTY_MINUTES_MINUTES } from '@/lib/availability/timeBlockUtils';
import {
  TEMPLATE_MISSING_CODE,
  TEMPLATE_MISSING_MESSAGE,
} from '@/lib/channelTemplates/missingTemplate';
import { parseJstInput } from '@/lib/dateTime';
import { createDbClient } from '@/lib/supabase/server';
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
 * エラーメッセージ定数
 */
const ERROR_MESSAGES = {
  USER_NOT_FOUND: 'ユーザーが見つかりません',
  SESSION_NOT_FOUND: 'セッションが見つかりません',
  CREATE_FAILED: SESSION_CREATE_FAILED_MESSAGE,
  NO_PERMISSION: 'この操作を行う権限がありません',
} as const;

/**
 * 画面で決めた ID で、セッションを作成する。
 * 同じ ID のセッションが既に本人のものとしてあれば、応答が届かずに送り直したものなので、成功にする。
 */
export const createSession = async (
  gameSessionId: string,
  input: CreateSessionInput,
  userId: string,
): Promise<Result<void>> => {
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

    const { error } = await supabase.rpc(
      'create_session_transaction',
      rpcArgs as Database['public']['Functions']['create_session_transaction']['Args'],
    );
    if (isNil(error)) return ok(undefined);

    // ID の重なりより先に、ほかの理由（選んだテンプレートが消えたなど）で断られることもある
    const { data: sent, error: sentError } = await supabase
      .from('game_sessions')
      .select('game_session_id')
      .eq('game_session_id', gameSessionId)
      .eq('created_by_id', userId)
      .maybeSingle();
    if (!isNil(sentError)) return err(new Error(sentError.message));
    if (!isNil(sent)) return ok(undefined);

    if (isUniqueViolation(error, 'game_sessions_pkey'))
      return err(idTakenError());
    return err(
      error.code === TEMPLATE_MISSING_CODE
        ? userFacingError(TEMPLATE_MISSING_MESSAGE)
        : new Error(error.message),
    );
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error(ERROR_MESSAGES.CREATE_FAILED),
    );
  }
};
