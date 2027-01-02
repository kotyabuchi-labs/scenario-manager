import { cache } from 'react';
import { isNil } from 'ramda';

import { comparePlayRecordsByStart, MAX_PLAY_RECORDS } from './playStats';

import { searchPublicSessions } from '@/app/(main)/sessions/adapter';
import {
  ParticipantStatuses,
  ParticipantTypes,
  SessionPhases,
} from '@/db/enum';
import { calcTotalTimeBlockMinutes } from '@/lib/availability/timeBlockUtils';
import { getAppLogger } from '@/lib/logger';
import { getReviewRole } from '@/lib/reviewRole';
import { quoteFilterValue } from '@/lib/supabase/filterValue';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { userNickname } from '@/lib/withdrawnUser';
import { err, ok, type Result } from '@/types/result';

import type { PublicSession } from '@/app/(main)/sessions/interface';
import type { Database } from '@/db/types';
import type { CompletedPlay, PlayRecord, User, UserReview } from './interface';

const logger = getAppLogger(['app', 'users']);
const CONFIRMED = ParticipantStatuses.CONFIRMED.value;
const HOSTED_RECRUITMENT_PAGE_SIZE = 100;
const COMPLETED_PLAY_PAGE_SIZE = 1000;
const REVIEW_PAGE_SIZE = 1000;
const PLAY_RECORD_PHASES = [
  SessionPhases.COMPLETED.value,
  SessionPhases.CANCELLED.value,
];

type Tables = Database['public']['Tables'];
type SessionDate = Pick<
  Tables['game_sessions']['Row'],
  'schedule_date' | 'scheduled_at'
>;

const getSessionStart = ({ schedule_date, scheduled_at }: SessionDate) =>
  schedule_date ?? scheduled_at;

/** セッションの GM か、確定した参加の役割から、本人の役割を決める。 */
const getPlayRole = (
  isKeeper: boolean,
  participantType:
    | Tables['session_participants']['Row']['participant_type']
    | undefined,
): PlayRecord['role'] => {
  if (isKeeper || participantType === ParticipantTypes.KEEPER.value)
    return ParticipantTypes.KEEPER.shortLabel;
  return participantType === ParticipantTypes.PLAYER.value
    ? ParticipantTypes.PLAYER.shortLabel
    : ParticipantTypes.SPECTATOR.shortLabel;
};

/** GM か、profile_participant に絞り込んだ参加者であるセッションを選ぶ条件。 */
const playedByFilter = (userId: string) =>
  `keeper_id.eq.${quoteFilterValue(userId)},profile_participant.not.is.null`;

/**
 * ページの URL の /users/ に続く部分（「@」とユーザーID）が指す利用者を取得する。
 * 「@」で始まらない URL は、どの利用者のものでもない。
 * メタデータと本文の両方で要るので、1つの要求の中で使い回す。
 */
export const getUserByPageId = cache(
  async (
    pageId: string,
  ): Promise<
    Result<Pick<
      User,
      | 'userId'
      | 'userName'
      | 'nickname'
      | 'bio'
      | 'image'
      | 'createdAt'
      | 'lastloginAt'
    > | null>
  > => {
    try {
      // Next.js は、URL の「@」を %40 にして渡す。
      const id = decodeURIComponent(pageId);
      if (!id.startsWith('@')) return ok(null);
      const supabase = await createDbClient();
      const { data, error } = await supabase
        .from('users')
        .select(
          'user_id, user_name, nickname, bio, image, created_at, lastlogin_at',
        )
        .eq('user_name', id.slice(1))
        .maybeSingle();

      if (!isNil(error)) throw error;
      return ok(isNil(data) ? null : camelCaseKeys(data));
    } catch (error) {
      logger.error`ユーザーの取得に失敗しました（pageId: ${pageId}）: ${error}`;
      return err(new Error('ユーザーを取得できませんでした'));
    }
  },
);

/** 閲覧者が読める、対象ユーザーの完了・中止セッションを、新しい順に上限まで取得する。 */
export const getUserPlayRecords = async (
  userId: string,
): Promise<Result<{ records: PlayRecord[]; isLimited: boolean }>> => {
  try {
    const supabase = await createDbClient();
    const makeQuery = () =>
      supabase
        .from('game_sessions')
        .select(`
          game_session_id, session_name, session_phase, keeper_id, schedule_date, scheduled_at,
          scenario:scenarios(scenario_id, name, system:scenario_systems(name)),
          participants:session_participants(user_id, participant_type, user:users(nickname, image)),
          profile_participant:session_participants(user_id),
          schedule_blocks:game_schedule_time_blocks(start_at, end_at)
        `)
        .eq('profile_participant.user_id', userId)
        // 辞退・未確定の参加は遊んだ記録にも参加者の顔にも入れない。
        .eq('profile_participant.participant_status', CONFIRMED)
        .eq('participants.participant_status', CONFIRMED)
        .or(playedByFilter(userId))
        .in('session_phase', PLAY_RECORD_PHASES);

    // 確定日程と初期の開催日時の各集合で上位を取り、開催順に合わせる。上限を超えたかが分かるよう、1件多く取る。
    const [confirmed, legacy] = await Promise.all([
      makeQuery()
        .not('schedule_date', 'is', null)
        .order('schedule_date', { ascending: false })
        .order('game_session_id', { ascending: true })
        .limit(MAX_PLAY_RECORDS + 1),
      makeQuery()
        .is('schedule_date', null)
        .order('scheduled_at', { ascending: false, nullsFirst: false })
        .order('game_session_id', { ascending: true })
        .limit(MAX_PLAY_RECORDS + 1),
    ]);
    const error = confirmed.error ?? legacy.error;
    if (!isNil(error)) throw error;

    const records = [...(confirmed.data ?? []), ...(legacy.data ?? [])].map(
      (session): PlayRecord => {
        const { scenario, participants, schedule_blocks: blocks } = session;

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
          role: getPlayRole(
            session.keeper_id === userId,
            participants.find(({ user_id }) => user_id === userId)
              ?.participant_type,
          ),
          participants: participants.map(({ user_id, user }) => ({
            userId: user_id,
            nickname: userNickname(user),
            image: user?.image ?? null,
          })),
        };
      },
    );

    records.sort(comparePlayRecordsByStart);
    return ok({
      records: records.slice(0, MAX_PLAY_RECORDS),
      isLimited: records.length > MAX_PLAY_RECORDS,
    });
  } catch (error) {
    logger.error`プレイ記録の取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('プレイ記録を取得できませんでした'));
  }
};

/** 閲覧者が読める、対象ユーザーの完了したセッションすべての、役割とシステムを取得する。 */
export const getCompletedPlays = async (
  userId: string,
): Promise<Result<CompletedPlay[]>> => {
  try {
    const supabase = await createDbClient();
    const plays: CompletedPlay[] = [];
    for (let offset = 0; ; offset += COMPLETED_PLAY_PAGE_SIZE) {
      const { data, error } = await supabase
        .from('game_sessions')
        .select(`
          keeper_id,
          scenario:scenarios(system:scenario_systems(name)),
          profile_participant:session_participants(participant_type)
        `)
        .eq('profile_participant.user_id', userId)
        .eq('profile_participant.participant_status', CONFIRMED)
        .or(playedByFilter(userId))
        .eq('session_phase', SessionPhases.COMPLETED.value)
        .order('game_session_id', { ascending: true })
        .range(offset, offset + COMPLETED_PLAY_PAGE_SIZE - 1);
      if (!isNil(error)) throw error;
      if (isNil(data)) return ok(plays);
      for (const { keeper_id, scenario, profile_participant } of data) {
        plays.push({
          role: getPlayRole(
            keeper_id === userId,
            profile_participant[0]?.participant_type,
          ),
          systemName: scenario?.system?.name ?? null,
        });
      }
      if (data.length < COMPLETED_PLAY_PAGE_SIZE) return ok(plays);
    }
  } catch (error) {
    logger.error`完了したセッションの取得に失敗しました（userId: ${userId}）: ${error}`;
    return err(new Error('完了したセッションを取得できませんでした'));
  }
};

/** 対象ユーザーが GM の募集中・準備中のセッションのうち、閲覧者に見えるもの（全体公開とフォロワーのみ）を取得する。 */
export const getHostedRecruitments = async (
  userId: string,
): Promise<Result<PublicSession[]>> => {
  try {
    const sessions: PublicSession[] = [];
    let totalCount: number;
    do {
      const result = await searchPublicSessions(
        { keeperId: userId },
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
    return err(new Error('主催中の募集を取得できませんでした'));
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
    return err(new Error('レビューを取得できませんでした'));
  }
};
