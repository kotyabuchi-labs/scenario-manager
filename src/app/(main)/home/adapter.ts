import { cache } from 'react';
import { isNil } from 'ramda';

import {
  ParticipantStatuses,
  ParticipantTypes,
  SchedulePhases,
  SessionPhases,
} from '@/db/enum';
import { selectCurrentUser } from '@/db/helpers';
import {
  getTokyoDayStart,
  parseTimestamp,
  withUtcOffsetFallback,
} from '@/lib/dateTime';
import { getSessionActionData } from '@/lib/getSessionActionData';
import {
  compareSessionSchedules,
  getConfirmedTimeBlocks,
  getTokyoDate,
  getUpcomingSessionSchedule,
  toSessionSchedule,
} from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';
import { err, ok, type Result } from '@/types/result';

import type { ScenarioCardData } from '../scenarios/interface';
import type {
  ActivityItem,
  CalendarSessionDate,
  HomeTodo,
  UpcomingSessionsData,
} from './interface';

/**
 * ダッシュボード用ユーザー情報を取得
 * React cache() でリクエスト内メモ化し、layout.tsx との重複呼び出しを排除
 */
export const getDashboardUser = cache(
  async (): Promise<
    Result<{ nickname: string; image: string | null; userId: string } | null>
  > => {
    try {
      const supabase = await createDbClient();
      const { data, error } = await selectCurrentUser(supabase)
        .select('user_id, nickname, image')
        .maybeSingle();

      if (error) {
        return err(new Error(error.message));
      }
      if (isNil(data)) return ok(null);

      return ok({
        nickname: data.nickname,
        image: data.image,
        userId: data.user_id,
      });
    } catch (e) {
      return err(e instanceof Error ? e : new Error('Unknown error'));
    }
  },
);

// 確定ブロックの日付は取得後に絞り込むため、表示件数より多く候補を取る。
const UPCOMING_SESSION_FETCH_LIMIT = 200;

/** 表示に使うJSTの日程と開始時刻で並べた先頭4件と、取得範囲内の総数を返す。 */
export const getUpcomingSessions = async (
  userId: string,
  today = getTokyoDate(),
): Promise<Result<UpcomingSessionsData>> => {
  try {
    const supabase = await createDbClient();

    const { data: participations, error: participationError } = await supabase
      .from('session_participants')
      .select(
        'session_id, participant_type, session:game_sessions!inner(session_phase)',
      )
      .eq('user_id', userId)
      .neq('session.session_phase', SessionPhases.COMPLETED.value)
      .neq('session.session_phase', SessionPhases.CANCELLED.value)
      .neq('participant_status', ParticipantStatuses.WITHDRAWN.value);
    if (participationError) return err(new Error(participationError.message));

    const roles = new Map(
      participations.map((p) => [p.session_id, p.participant_type]),
    );
    const conditions = [`manager_ids.cs.{${userId}}`];
    if (roles.size > 0) {
      conditions.push(`game_session_id.in.(${[...roles.keys()].join(',')})`);
    }

    const { data, error } = await supabase
      .from('game_sessions')
      .select(
        `
        game_session_id, session_name, session_phase, schedule_phase, schedule_date,
        created_by_id, keeper_id,
        scenario:scenarios(system:scenario_systems(name, color)),
        schedule_blocks:game_schedule_time_blocks(start_at, end_at)
        `,
      )
      .or(conditions.join(','))
      .neq('session_phase', SessionPhases.COMPLETED.value)
      .neq('session_phase', SessionPhases.CANCELLED.value)
      .order('game_session_id', { ascending: false })
      .limit(UPCOMING_SESSION_FETCH_LIMIT);
    if (error) return err(new Error(error.message));

    const sessions = data.flatMap((session) => {
      const schedule = getUpcomingSessionSchedule(
        session.schedule_date,
        getConfirmedTimeBlocks(
          session.schedule_phase,
          session.schedule_blocks,
        ).map(({ start_at, end_at }) => ({
          startAt: start_at,
          endAt: end_at,
        })),
        today,
      );
      if (!schedule) return [];

      return [
        {
          gameSessionId: session.game_session_id,
          sessionName: session.session_name,
          sessionPhase: session.session_phase,
          systemName: session.scenario?.system?.name ?? null,
          systemColor: session.scenario?.system?.color ?? null,
          isHost: session.created_by_id === userId,
          role:
            session.keeper_id === userId
              ? ParticipantTypes.KEEPER.value
              : (roles.get(session.game_session_id) ?? null),
          schedule,
        },
      ];
    });

    sessions.sort((a, b) => compareSessionSchedules(a.schedule, b.schedule));
    return ok({
      totalCount: sessions.length,
      hasMore: data.length === UPCOMING_SESSION_FETCH_LIMIT,
      sessions: sessions.slice(0, 4),
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 主催卓の参加申請と、自分のスケジュール提出待ちを取得する。 */
export const getHomeTodos = async (
  userId: string,
): Promise<Result<HomeTodo[]>> => {
  try {
    const supabase = await createDbClient();
    const adjustingSessions = <Columns extends string>(columns: Columns) =>
      supabase
        .from('game_sessions')
        .select(columns)
        .eq('schedule_phase', SchedulePhases.ADJUSTING.value)
        .neq('session_phase', SessionPhases.COMPLETED.value)
        .neq('session_phase', SessionPhases.CANCELLED.value);

    const [actionData, hosted, participating] = await Promise.all([
      getSessionActionData(supabase, userId, { kind: 'todo' }),
      adjustingSessions('game_session_id, session_name').contains(
        'manager_ids',
        [userId],
      ),
      adjustingSessions(
        'game_session_id, session_name, participant:session_participants!inner(user_id)',
      )
        .eq('participant.user_id', userId)
        .eq(
          'participant.participant_status',
          ParticipantStatuses.CONFIRMED.value,
        ),
    ]);

    if (!actionData.success) return actionData;
    if (hosted.error) return err(new Error(hosted.error.message));
    if (participating.error) return err(new Error(participating.error.message));

    // 主催と参加で同じ卓を重ねず、本人の提出行がある卓を取り除く。
    const awaitingSubmission = new Map(
      [...hosted.data, ...participating.data].map((session) => [
        session.game_session_id,
        session.session_name,
      ]),
    );
    for (const sessionId of actionData.data.submittedSessionIds) {
      awaitingSubmission.delete(sessionId);
    }

    return ok([
      ...actionData.data.pendingApplications.map((session) => ({
        kind: 'application' as const,
        ...session,
      })),
      ...[...awaitingSubmission]
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([gameSessionId, sessionName]) => ({
          kind: 'availability' as const,
          gameSessionId,
          sessionName,
        })),
    ]);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 新着シナリオを取得（最大4件）
 */
export const getNewScenarios = async (): Promise<
  Result<Omit<ScenarioCardData, 'isFavorite'>[]>
> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('scenarios')
      .select(
        `
        scenarioId:scenario_id, name, description, scenarioImageUrl:scenario_image_url,
        minPlayer:min_player, maxPlayer:max_player,
        minPlaytime:min_playtime, maxPlaytime:max_playtime,
        system:scenario_systems(name, color),
        scenarioTags:scenario_tags(
          tag:tags(tagId:tag_id, name, color)
        )
      `,
      )
      .order('created_at', { ascending: false })
      .limit(4);

    if (error) {
      return err(new Error(error.message));
    }

    return ok(data);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 種類ごとに最近のアクティビティを最大5件取得し、日時の降順で返す。
 */
export const getRecentActivity = async (
  userId: string,
): Promise<Result<ActivityItem[]>> => {
  try {
    const supabase = await createDbClient();

    // 4種類のアクティビティを並列取得
    const [participantResult, scenarioResult, completedResult, reviewResult] =
      await Promise.all([
        // 1. セッションへの参加者
        supabase
          .from('session_participants')
          .select(
            'user_id, applied_at, session_id, participant_status, user:users(nickname), session:game_sessions!inner(session_name)',
          )
          .contains('session.manager_ids', [userId])
          .neq('user_id', userId)
          .neq('participant_status', ParticipantStatuses.WITHDRAWN.value)
          .not('applied_at', 'is', null)
          .order('applied_at', { ascending: false })
          .limit(5),

        // 2. シナリオ更新
        supabase
          .from('scenarios')
          .select('scenario_id, name, updated_at')
          .eq('created_by_id', userId)
          .order('updated_at', { ascending: false })
          .limit(5),

        // 3. セッション完了
        supabase
          .from('game_sessions')
          .select('game_session_id, session_name, completed_at, updated_at')
          .contains('manager_ids', [userId])
          .eq('session_phase', SessionPhases.COMPLETED.value)
          .order('completed_at', { ascending: false, nullsFirst: false })
          .order('updated_at', { ascending: false })
          .limit(5),

        // 4. レビュー投稿
        supabase
          .from('user_reviews')
          .select('user_review_id, created_at, scenario:scenarios!inner(name)')
          .eq('scenario.created_by_id', userId)
          .neq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

    const error =
      participantResult.error ??
      scenarioResult.error ??
      completedResult.error ??
      reviewResult.error;
    if (error) return err(new Error(error.message));

    const activities: ActivityItem[] = [];

    // 参加者アクティビティ
    for (const p of participantResult.data ?? []) {
      if (!p.applied_at) continue;
      const actorName = p.user?.nickname ?? '不明';
      const targetName = p.session.session_name;
      const action =
        p.participant_status === ParticipantStatuses.CONFIRMED.value
          ? '参加しました'
          : '参加を申請しました';
      activities.push({
        id: `participant-${p.session_id}-${p.user_id}`,
        type: 'participant_joined',
        description: `${actorName}さんが「${targetName}」に${action}`,
        actorName,
        targetName,
        timestamp: withUtcOffsetFallback(p.applied_at),
      });
    }

    // シナリオ更新アクティビティ
    for (const s of scenarioResult.data ?? []) {
      activities.push({
        id: `scenario-${s.scenario_id}`,
        type: 'scenario_updated',
        description: `あなたの「${s.name}」が更新されました`,
        actorName: '',
        targetName: s.name,
        timestamp: withUtcOffsetFallback(s.updated_at),
      });
    }

    // セッション完了アクティビティ
    for (const s of completedResult.data ?? []) {
      activities.push({
        id: `session-${s.game_session_id}`,
        type: 'session_completed',
        description: `「${s.session_name}」が完了しました。感想を書きませんか`,
        actorName: '',
        targetName: s.session_name,
        timestamp: withUtcOffsetFallback(s.completed_at ?? s.updated_at),
      });
    }

    // レビューアクティビティ
    for (const r of reviewResult.data ?? []) {
      const targetName = r.scenario.name;
      activities.push({
        id: `review-${r.user_review_id}`,
        type: 'review_created',
        description: `あなたの「${targetName}」に新しいレビューが付きました`,
        actorName: '',
        targetName,
        timestamp: withUtcOffsetFallback(r.created_at),
      });
    }

    return ok(
      activities.sort(
        (a, b) =>
          parseTimestamp(b.timestamp).getTime() -
          parseTimestamp(a.timestamp).getTime(),
      ),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 日本時間の指定期間（終了日を含まない）のセッション日程を取得（カレンダー用）
 * ユーザーが参加または主催しているセッションの日程を返す
 */
export const getSessionDatesForRange = async (
  userId: string,
  startDate: string,
  endDateExclusive: string,
): Promise<Result<CalendarSessionDate[]>> => {
  try {
    const supabase = await createDbClient();

    const rangeStart = getTokyoDayStart(startDate);
    const rangeEnd = getTokyoDayStart(endDateExclusive);
    const columns = 'game_session_id, session_name, schedule_date';
    const [participantResult, keeperResult] = await Promise.all([
      supabase
        .from('session_participants')
        .select(`session:game_sessions!inner(${columns})`)
        .eq('user_id', userId)
        .neq('participant_status', ParticipantStatuses.WITHDRAWN.value)
        .gte('session.schedule_date', rangeStart)
        .lt('session.schedule_date', rangeEnd),
      supabase
        .from('game_sessions')
        .select(columns)
        .contains('manager_ids', [userId])
        .gte('schedule_date', rangeStart)
        .lt('schedule_date', rangeEnd),
    ]);

    if (participantResult.error) {
      return err(new Error(participantResult.error.message));
    }
    if (keeperResult.error) {
      return err(new Error(keeperResult.error.message));
    }
    const sessions = new Map(
      keeperResult.data.map((session) => [session.game_session_id, session]),
    );
    for (const { session } of participantResult.data) {
      sessions.set(session.game_session_id, session);
    }

    return ok(
      [...sessions.values()].flatMap((session) =>
        toSessionSchedule([], session.schedule_date).map(({ date }) => ({
          scheduleDate: date,
          sessionId: session.game_session_id,
          sessionName: session.session_name,
        })),
      ),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
