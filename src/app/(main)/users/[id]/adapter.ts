import { isNil } from 'ramda';

import { comparePlayRecordsByStart } from './playStats';

import { searchPublicSessions } from '@/app/(main)/sessions/adapter';
import {
  ParticipantStatuses,
  ParticipantTypes,
  SessionPhases,
} from '@/db/enum';
import { calcTotalTimeBlockMinutes } from '@/lib/availability/timeBlockUtils';
import { getAppLogger } from '@/lib/logger';
import { getReviewRole } from '@/lib/reviewRole';
import { withUtcOffsetFallback } from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { PublicSession } from '@/app/(main)/sessions/interface';
import type { Database } from '@/db/types';
import type { PlayRecord, User, UserReview } from './interface';

const logger = getAppLogger(['app', 'users']);
const MAX_PLAY_RECORDS = 100;
const CONFIRMED = ParticipantStatuses.CONFIRMED.value;
const HOSTED_RECRUITMENT_PAGE_SIZE = 100;
const REVIEW_PAGE_SIZE = 1000;
const PLAY_RECORD_PHASES = [
  SessionPhases.COMPLETED.value,
  SessionPhases.CANCELLED.value,
];

type SessionDate = Pick<
  Database['public']['Tables']['game_sessions']['Row'],
  'schedule_date' | 'scheduled_at'
>;

const getSessionStart = ({ schedule_date, scheduled_at }: SessionDate) => {
  const startsAt = schedule_date ?? scheduled_at;
  return isNil(startsAt) ? null : withUtcOffsetFallback(startsAt);
};

/**
 * ユーザーIDでユーザーを取得する
 */
export const getUserById = async (
  userId: string,
): Promise<
  Result<Pick<
    User,
    'userName' | 'nickname' | 'bio' | 'image' | 'createdAt' | 'lastloginAt'
  > | null>
> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_name, nickname, bio, image, created_at, lastlogin_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (!isNil(error)) throw error;
    return ok(isNil(data) ? null : camelCaseKeys(data));
  } catch (error) {
    logger.error`ユーザーの取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('ユーザーの取得に失敗しました'));
  }
};

/** 閲覧者が読める、対象ユーザーの完了・中止セッションを取得する。 */
export const getUserPlayRecords = async (
  userId: string,
): Promise<Result<PlayRecord[]>> => {
  try {
    const supabase = await createDbClient();
    // or() に渡す主催者 ID は PostgREST のフィルター値として引用する。
    const quotedUserId = userId.replace(/[\\"]/g, '\\$&');
    const makeQuery = () =>
      supabase
        .from('game_sessions')
        .select(`
          game_session_id, session_name, session_phase, keeper_id, schedule_date, scheduled_at,
          scenario:scenarios(scenario_id, name, system:scenario_systems(name)),
          participants:session_participants(user_id, participant_type, user:users(nickname, image)),
          profile_participant:session_participants(),
          schedule_blocks:game_schedule_time_blocks(start_at, end_at)
        `)
        .eq('profile_participant.user_id', userId)
        // 辞退・未確定の参加は遊んだ記録にも参加者の顔にも入れない。
        .eq('profile_participant.participant_status', CONFIRMED)
        .eq('participants.participant_status', CONFIRMED)
        .or(`keeper_id.eq."${quotedUserId}",profile_participant.not.is.null`)
        .in('session_phase', PLAY_RECORD_PHASES);

    // 確定日程と初期の開催日時の各集合で上位を取り、開催順に合わせる。
    const [confirmed, legacy] = await Promise.all([
      makeQuery()
        .not('schedule_date', 'is', null)
        .order('schedule_date', { ascending: false })
        .order('game_session_id', { ascending: true })
        .limit(MAX_PLAY_RECORDS),
      makeQuery()
        .is('schedule_date', null)
        .order('scheduled_at', { ascending: false, nullsFirst: false })
        .order('game_session_id', { ascending: true })
        .limit(MAX_PLAY_RECORDS),
    ]);
    const error = confirmed.error ?? legacy.error;
    if (!isNil(error)) throw error;

    const records = [...(confirmed.data ?? []), ...(legacy.data ?? [])].map(
      (session): PlayRecord => {
        const { scenario, participants, schedule_blocks: blocks } = session;
        const participantType = participants.find(
          (participant) => participant.user_id === userId,
        )?.participant_type;
        const isGm =
          session.keeper_id === userId ||
          participantType === ParticipantTypes.KEEPER.value;

        return {
          gameSessionId: session.game_session_id,
          sessionName: session.session_name,
          sessionPhase: session.session_phase,
          scenario: isNil(scenario)
            ? null
            : {
                scenarioId: scenario.scenario_id,
                name: scenario.name,
                systemName: scenario.system?.name ?? null,
              },
          startsAt: getSessionStart(session),
          durationMinutes:
            session.session_phase === SessionPhases.COMPLETED.value &&
            blocks.length > 0
              ? calcTotalTimeBlockMinutes(blocks.map(camelCaseKeys))
              : null,
          role: isGm
            ? ParticipantTypes.KEEPER.shortLabel
            : participantType === ParticipantTypes.PLAYER.value
              ? ParticipantTypes.PLAYER.shortLabel
              : ParticipantTypes.SPECTATOR.shortLabel,
          participants: participants.map(({ user_id, user }) => ({
            userId: user_id,
            nickname: user?.nickname ?? null,
            image: user?.image ?? null,
          })),
        };
      },
    );

    records.sort(comparePlayRecordsByStart);
    return ok(records.slice(0, MAX_PLAY_RECORDS));
  } catch (error) {
    logger.error`プレイ記録の取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('プレイ記録の取得に失敗しました'));
  }
};

/** 対象ユーザーが主催する、募集中・準備中の公開セッションを取得する。 */
export const getHostedRecruitments = async (
  userId: string,
): Promise<Result<PublicSession[]>> => {
  try {
    const sessions: PublicSession[] = [];
    let totalCount: number;
    do {
      const result = await searchPublicSessions(
        { creatorId: userId },
        'date_asc',
        HOSTED_RECRUITMENT_PAGE_SIZE,
        sessions.length,
      );
      if (!result.success) throw result.error;
      if (result.data.sessions.length === 0) break;
      sessions.push(...result.data.sessions);
      totalCount = result.data.totalCount;
    } while (sessions.length < totalCount);
    return ok(sessions);
  } catch (error) {
    logger.error`主催中の募集の取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('主催中の募集の取得に失敗しました'));
  }
};

/** 対象ユーザーが書いたレビューを新しい順に取得する。 */
export const getUserReviews = async (
  userId: string,
): Promise<Result<UserReview[]>> => {
  try {
    const supabase = await createDbClient();
    const reviews: UserReview[] = [];
    for (let offset = 0; ; offset += REVIEW_PAGE_SIZE) {
      const { data, error } = await supabase
        .from('user_reviews')
        .select(`
          *,
          scenario:scenarios(scenario_id, name),
          session:game_sessions(keeper_id, schedule_date, scheduled_at)
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('user_review_id', { ascending: true })
        .range(offset, offset + REVIEW_PAGE_SIZE - 1);
      if (!isNil(error)) throw error;
      if (isNil(data)) return ok(reviews);
      for (const { scenario, session, ...review } of data) {
        reviews.push({
          ...camelCaseKeys(review),
          scenario: isNil(scenario) ? null : camelCaseKeys(scenario),
          session: isNil(session)
            ? null
            : {
                keeperId: session.keeper_id,
                startsAt: getSessionStart(session),
              },
          role: getReviewRole(review.user_id, session),
        });
      }
      if (data.length < REVIEW_PAGE_SIZE) return ok(reviews);
    }
  } catch (error) {
    logger.error`レビューの取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('レビューの取得に失敗しました'));
  }
};
