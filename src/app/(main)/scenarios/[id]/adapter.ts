import { isNil, isNotNil, sum } from 'ramda';

import { REVIEW_PAGE_SIZE } from './interface';
import {
  REVIEW_ALREADY_POSTED_MESSAGE,
  VIDEO_ALREADY_REGISTERED_MESSAGE,
} from './messages';

import { ParticipantStatuses, SessionPhases } from '@/db/enum';
import { isUniqueViolation } from '@/db/helpers';
import { idTakenError, userFacingError } from '@/lib/actionFailure';
import { getAppLogger } from '@/lib/logger';
import { getReviewRole } from '@/lib/reviewRole';
import {
  compareSessionSchedules,
  getFirstSessionSchedule,
} from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type {
  RegistrableSession,
  ReviewCursor,
  ReviewPage,
  ReviewSortOption,
  ScenarioDetail,
  SessionWithKeeper,
  UserPreference,
  UserReview,
  VideoLink,
  VideoLinkWithSession,
} from './interface';
import type { ReviewFormValues, VideoFormValues } from './schema';

const logger = getAppLogger(['app', 'scenarios']);

type CreateVideoInput = VideoFormValues &
  Pick<VideoLink, 'videoLinkId' | 'scenarioId' | 'createdById'>;

type CreateReviewInput = ReviewFormValues &
  Pick<UserReview, 'userReviewId' | 'scenarioId' | 'userId'> & {
    sessionId?: string | undefined;
    isPlayedMarked: boolean;
  };

/** シナリオのレビュー件数と、評価の付いたレビューの平均（小数第1位まで）を取得する。 */
export const getScenarioReviewStats = async (
  scenarioId: string,
): Promise<Result<{ reviewCount: number; avgRating: number | null }>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('user_reviews')
      .select('rating')
      .eq('scenario_id', scenarioId);

    if (error) return err(new Error(error.message));
    const reviews = data ?? [];
    const ratings = reviews.map(({ rating }) => rating).filter(isNotNil);
    // 4.35 のような平均は小数で正確に表せないので、合計を整数のまま10倍して四捨五入する。
    const avgRating =
      ratings.length > 0
        ? Math.round((sum(ratings) * 10) / ratings.length) / 10
        : null;
    return ok({ reviewCount: reviews.length, avgRating });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * シナリオ詳細を取得する
 */
export const getScenarioDetail = async (
  id: string,
): Promise<Result<ScenarioDetail | null>> => {
  try {
    const supabase = await createDbClient();

    // シナリオ基本情報取得
    const { data: scenario, error } = await supabase
      .from('scenarios')
      .select(
        '*, system:scenario_systems(*), scenarioTags:scenario_tags(tag:tags(*))',
      )
      .eq('scenario_id', id)
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    if (isNil(scenario)) {
      return ok(null);
    }

    const stats = await getScenarioReviewStats(id);
    const { reviewCount, avgRating } = stats.success
      ? stats.data
      : { reviewCount: 0, avgRating: null };

    const s = camelCaseKeys(scenario as Record<string, unknown>);

    // タグをフラット化
    const scenarioTags = ((s as Record<string, unknown>).scenarioTags ??
      []) as Array<{
      tag: Record<string, unknown>;
    }>;
    const flatTags = scenarioTags.map((st) => st.tag);

    return ok({
      ...s,
      tags: flatTags,
      avgRating,
      reviewCount,
    } as ScenarioDetail);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** カンマや括弧を含む値でも、1つの値として絞り込みに渡す。 */
const quote = (value: string) => `"${value}"`;

/** 並び順のうえで、カーソルのレビューより後ろにあるものだけに絞る条件。 */
const afterCursor = (
  sort: ReviewSortOption,
  { userReviewId, createdAt, rating }: ReviewCursor,
) => {
  const older = `created_at.lt.${quote(createdAt)},and(created_at.eq.${quote(createdAt)},user_review_id.gt.${quote(userReviewId)})`;
  if (sort === 'newest') return older;
  // 評価の無いレビューは、どちらの評価順でも最後に並ぶ。
  if (isNil(rating)) return `and(rating.is.null,or(${older}))`;
  const next = sort === 'rating_high' ? 'lt' : 'gt';
  return `rating.${next}.${rating},rating.is.null,and(rating.eq.${rating},or(${older}))`;
};

/**
 * シナリオのレビューを、並び順の先頭またはカーソルの次から1ページ分取得する。
 * 並びの値が同じなら新しいもの、それも同じなら ID の順にして、続きを読んでも重複や抜けが出ないようにする。
 */
export const getScenarioReviews = async (
  scenarioId: string,
  sort: ReviewSortOption = 'newest',
  cursor: ReviewCursor | null = null,
): Promise<Result<ReviewPage>> => {
  try {
    const supabase = await createDbClient();

    const { count, error: countError } = await supabase
      .from('user_reviews')
      .select('user_review_id', { count: 'exact' })
      .limit(0)
      .eq('scenario_id', scenarioId);
    if (!isNil(countError)) {
      logger.error`レビューの件数を取得できませんでした（scenarioId: ${scenarioId}）: ${countError}`;
    }

    const query = supabase
      .from('user_reviews')
      .select(
        '*, user:users(user_id, nickname, user_name, image), session:game_sessions(keeper_id)',
      )
      .eq('scenario_id', scenarioId);
    if (sort !== 'newest') {
      query.order('rating', {
        ascending: sort === 'rating_low',
        nullsFirst: false,
      });
    }
    if (!isNil(cursor)) query.or(afterCursor(sort, cursor));
    // 続きがあるかを件数に頼らず知るため、1件多く取る。
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .order('user_review_id')
      .limit(REVIEW_PAGE_SIZE + 1);
    if (error) return err(new Error(error.message));

    return ok({
      reviews: data
        .slice(0, REVIEW_PAGE_SIZE)
        .map(({ session, ...review }) => ({
          ...camelCaseKeys(review),
          role: getReviewRole(review.user_id, session),
        })),
      totalCount: isNil(countError) ? count : null,
      hasMore: data.length > REVIEW_PAGE_SIZE,
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 利用者がシナリオに投稿したレビュー。投稿していなければ null を返す。 */
export const getOwnReview = async (
  scenarioId: string,
  userId: string,
): Promise<Result<UserReview | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('user_reviews')
      .select('*')
      .eq('scenario_id', scenarioId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!isNil(error)) return err(new Error(error.message));
    return ok(isNil(data) ? null : camelCaseKeys(data));
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 閲覧者に公開されている、キャンセル以外の関連セッションを取得する。
 */
export const getScenarioSessions = async (
  scenarioId: string,
  viewerUserId: string | null,
): Promise<Result<SessionWithKeeper[]>> => {
  try {
    const supabase = await createDbClient();
    const query = supabase
      .from('game_sessions')
      .select(`
        game_session_id, session_name, session_phase,
        schedule_date, scheduled_at, max_participant_count, remaining_seat_count,
        participants:session_participants(
          participant_type, participant_status, user:users(user_id, nickname, image)
        ),
        viewer:session_participants(user_id)
      `)
      .eq('scenario_id', scenarioId)
      .neq('session_phase', 'CANCELLED');

    if (isNil(viewerUserId)) {
      query.eq('visibility', 'PUBLIC');
    } else {
      // viewer は公開判定のためだけの埋め込み。閲覧者本人の、参加をやめていない
      // 参加者行だけに絞り、「PUBLIC か、viewer が空でない（GM・参加者である）」セッションを残す。
      // 表示用の参加者（participants）は全員分のまま。
      query
        .eq('viewer.user_id', viewerUserId)
        .neq('viewer.participant_status', ParticipantStatuses.WITHDRAWN.value)
        .or('visibility.eq.PUBLIC,viewer.not.is.null');
    }

    // 件数で切らない。並び順（今後の日程が先）は取得後に決めるので、DB で切ると
    // 今後のセッションが落ちて次回の開催を誤る。表示件数は sortRelatedSessions が絞る。
    const { data, error } = await query;
    if (error) {
      return err(new Error(error.message));
    }

    const sessions: SessionWithKeeper[] = (data ?? []).map((session) => {
      const { participants, max_participant_count: maxCount } = session;
      const keeper = participants.find(
        ({ participant_type, participant_status }) =>
          participant_type === 'KEEPER' && participant_status === 'CONFIRMED',
      )?.user;

      return {
        gameSessionId: session.game_session_id,
        sessionName: session.session_name,
        sessionPhase: session.session_phase,
        keeper: isNil(keeper)
          ? null
          : {
              userId: keeper.user_id,
              nickname: keeper.nickname ?? '',
              image: keeper.image,
            },
        participantCount:
          maxCount === 0
            ? participants.filter(
                ({ participant_status, participant_type }) =>
                  participant_status === 'CONFIRMED' &&
                  (participant_type === 'KEEPER' ||
                    participant_type === 'PLAYER'),
              ).length
            : Math.max(0, maxCount - session.remaining_seat_count),
        maxParticipantCount: maxCount === 0 ? null : maxCount,
        schedule: getFirstSessionSchedule(
          [],
          session.schedule_date ?? session.scheduled_at,
        ),
      };
    });

    return ok(sessions);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * シナリオの動画リンク一覧を取得する
 */
export const getScenarioVideoLinks = async (
  scenarioId: string,
  limit = 20,
): Promise<Result<VideoLinkWithSession[]>> => {
  try {
    const supabase = await createDbClient();

    const { data, error } = await supabase
      .from('video_links')
      .select(
        '*, session:game_sessions(game_session_id), user:users(user_id, user_name, nickname)',
      )
      .eq('scenario_id', scenarioId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return err(new Error(error.message));
    }

    return ok(
      (data ?? []).map(
        (v) =>
          camelCaseKeys(v as Record<string, unknown>) as VideoLinkWithSession,
      ),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 利用者が主催者・GM・確定した参加者（観戦者を含む）だった、このシナリオの完了したセッションを、開催日の新しい順に取得する。 */
export const getRegistrableSessions = async (
  scenarioId: string,
  userId: string,
): Promise<Result<RegistrableSession[]>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('game_sessions')
      .select(
        'game_session_id, session_name, schedule_date, scheduled_at, viewer:session_participants(user_id)',
      )
      .eq('scenario_id', scenarioId)
      .eq('session_phase', SessionPhases.COMPLETED.value)
      .eq('viewer.user_id', userId)
      .eq('viewer.participant_status', ParticipantStatuses.CONFIRMED.value)
      .or(`manager_ids.cs.{${userId}},viewer.not.is.null`)
      .order('game_session_id', { ascending: false });
    if (!isNil(error)) return err(new Error(error.message));

    return ok(
      (data ?? [])
        .map((session) => ({
          gameSessionId: session.game_session_id,
          sessionName: session.session_name,
          schedule: getFirstSessionSchedule(
            [],
            session.schedule_date ?? session.scheduled_at,
          ),
        }))
        .sort((left, right) => {
          // 開催日の分からないセッションは最後に並べる
          if (isNil(left.schedule) || isNil(right.schedule))
            return Number(isNil(left.schedule)) - Number(isNil(right.schedule));
          return compareSessionSchedules(right.schedule, left.schedule);
        }),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * シナリオをプレイ済みにした利用者の人数を取得する
 *
 * user_scenario_preferences は RLS で未ログインには読めないため、
 * 件数だけを返す count_scenario_players 関数で数える。
 */
export const getScenarioPlayedCount = async (
  scenarioId: string,
): Promise<Result<number>> => {
  try {
    const supabase = await createDbClient();

    const { data, error } = await supabase.rpc('count_scenario_players', {
      p_scenario_ids: [scenarioId],
    });

    if (error) {
      return err(new Error(error.message));
    }

    // プレイ済みの利用者がいないシナリオは行が返らない
    return ok(data?.[0]?.played_count ?? 0);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * ユーザーのシナリオ経験情報を取得する
 */
export const getUserScenarioPreference = async (
  scenarioId: string,
  userId: string,
): Promise<Result<UserPreference | null>> => {
  try {
    const supabase = await createDbClient();

    const { data: preference, error } = await supabase
      .from('user_scenario_preferences')
      .select('is_like, is_played, is_watched, can_keeper, had_scenario')
      .eq('scenario_id', scenarioId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    if (isNil(preference)) {
      return ok(null);
    }

    return ok({
      isLike: preference.is_like,
      isPlayed: preference.is_played,
      isWatched: preference.is_watched,
      canKeeper: preference.can_keeper,
      hadScenario: preference.had_scenario,
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** お気に入りかプレイ済みを、指定された状態で保存する。ほかの記録は変えない。 */
const savePreference = async (
  scenarioId: string,
  userId: string,
  preference: { is_like: boolean } | { is_played: boolean },
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    const { data: inserted, error: insertError } = await supabase
      .from('user_scenario_preferences')
      .upsert(
        {
          scenario_id: scenarioId,
          user_id: userId,
          is_like: false,
          is_played: false,
          is_watched: false,
          can_keeper: false,
          had_scenario: false,
          ...preference,
        },
        { onConflict: 'scenario_id,user_id', ignoreDuplicates: true },
      )
      .select('scenario_id');

    if (insertError) return err(new Error(insertError.message));
    if (inserted?.length) return ok(undefined);

    // 既存レコードでは他の設定を保持するため、指定された項目だけを更新する。
    const { error } = await supabase
      .from('user_scenario_preferences')
      .update(preference)
      .eq('scenario_id', scenarioId)
      .eq('user_id', userId);

    return error ? err(new Error(error.message)) : ok(undefined);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 指定されたお気に入り状態を保存する。
 */
export const setFavorite = (
  scenarioId: string,
  userId: string,
  isFavorite: boolean,
) => savePreference(scenarioId, userId, { is_like: isFavorite });

/**
 * プレイ済み状態をトグルする
 */
export const togglePlayed = async (
  scenarioId: string,
  userId: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();

    const { data: existing, error: readError } = await supabase
      .from('user_scenario_preferences')
      .select('is_played')
      .eq('scenario_id', scenarioId)
      .eq('user_id', userId)
      .maybeSingle();

    if (readError) {
      return err(new Error(readError.message));
    }

    if (isNil(existing)) {
      const { error } = await supabase
        .from('user_scenario_preferences')
        .insert({
          scenario_id: scenarioId,
          user_id: userId,
          is_like: false,
          is_played: true,
          is_watched: false,
          can_keeper: false,
          had_scenario: false,
        });
      return error ? err(new Error(error.message)) : ok(true);
    }

    const newValue = !existing.is_played;
    const { error } = await supabase
      .from('user_scenario_preferences')
      .update({ is_played: newValue })
      .eq('scenario_id', scenarioId)
      .eq('user_id', userId);

    return error ? err(new Error(error.message)) : ok(newValue);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 操作した利用者のレビューを投稿する。isPlayedMarked なら、プレイ済みも1つの処理で保存する。
 * 同じ ID のレビューが既に本人のものとしてあれば、応答が届かずに送り直したものなので、その内容に合わせる。
 */
export const createReview = async ({
  userId,
  userReviewId,
  scenarioId,
  sessionId,
  rating,
  openComment,
  spoilerComment,
  isPlayedMarked,
}: CreateReviewInput): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('create_review', {
      p_user_review_id: userReviewId,
      p_scenario_id: scenarioId,
      p_mark_played: isPlayedMarked,
      ...(isNil(sessionId) ? {} : { p_session_id: sessionId }),
      ...(isNil(rating) ? {} : { p_rating: rating }),
      ...(isNil(openComment) ? {} : { p_open_comment: openComment }),
      ...(isNil(spoilerComment) ? {} : { p_spoiler_comment: spoilerComment }),
    });
    if (isNil(error)) return ok(undefined);
    const isIdTaken = isUniqueViolation(error, 'user_reviews_pkey');
    const isAlreadyPosted = isUniqueViolation(
      error,
      'user_reviews_scenario_id_user_id_unique',
    );
    if (!isIdTaken && !isAlreadyPosted) return err(new Error(error.message));

    const { data: sent, error: sentError } = await supabase
      .from('user_reviews')
      .update({
        rating,
        open_comment: openComment,
        spoiler_comment: spoilerComment,
      })
      .eq('user_review_id', userReviewId)
      .eq('scenario_id', scenarioId)
      .eq('user_id', userId)
      .select('user_review_id');
    if (!isNil(sentError)) return err(new Error(sentError.message));
    if (!sent?.length) {
      return err(
        isIdTaken
          ? idTakenError()
          : userFacingError(REVIEW_ALREADY_POSTED_MESSAGE),
      );
    }
    if (!isPlayedMarked) return ok(undefined);
    return await savePreference(scenarioId, userId, { is_played: true });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * レビューを更新する
 */
export const updateReview = async (
  reviewId: string,
  { rating, openComment, spoilerComment }: ReviewFormValues,
  userId: string,
): Promise<Result<UserReview | null>> => {
  try {
    const supabase = await createDbClient();

    const { data: updated, error } = await supabase
      .from('user_reviews')
      .update({
        rating,
        open_comment: openComment,
        spoiler_comment: spoilerComment,
      })
      .eq('user_review_id', reviewId)
      .eq('user_id', userId)
      .select()
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    if (isNil(updated)) {
      return ok(null);
    }

    return ok(camelCaseKeys(updated as Record<string, unknown>) as UserReview);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * レビューを削除する
 */
export const deleteReview = async (
  reviewId: string,
  userId: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();

    const { data, error } = await supabase
      .from('user_reviews')
      .delete()
      .eq('user_review_id', reviewId)
      .eq('user_id', userId)
      .select('user_review_id');

    if (error) {
      return err(new Error(error.message));
    }

    return ok((data ?? []).length > 0);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** プレイ動画を登録する。登録できる人とセッションは、RLS が確かめる。 */
export const createVideo = async ({
  videoLinkId,
  scenarioId,
  sessionId,
  createdById,
  videoUrl,
  title,
  spoiler,
}: CreateVideoInput): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.from('video_links').insert({
      video_link_id: videoLinkId,
      scenario_id: scenarioId,
      session_id: sessionId,
      created_by_id: createdById,
      video_url: videoUrl,
      title,
      spoiler,
    });
    if (isNil(error)) return ok(undefined);
    const isIdTaken = isUniqueViolation(error, 'video_links_pkey');
    const isAlreadyRegistered = isUniqueViolation(
      error,
      'video_links_video_url_unique',
    );
    if (!isIdTaken && !isAlreadyRegistered) {
      return err(new Error(error.message));
    }

    const { data: sent, error: sentError } = await supabase
      .from('video_links')
      .select('video_link_id')
      .eq('video_link_id', videoLinkId)
      .eq('scenario_id', scenarioId)
      .eq('created_by_id', createdById)
      .maybeSingle();
    if (!isNil(sentError)) return err(new Error(sentError.message));
    if (!isNil(sent)) return ok(undefined);
    return err(
      isIdTaken
        ? idTakenError()
        : userFacingError(VIDEO_ALREADY_REGISTERED_MESSAGE),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 利用者が登録した動画を削除し、削除したかを返す。 */
export const deleteVideo = async (
  videoLinkId: string,
  userId: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('video_links')
      .delete()
      .eq('video_link_id', videoLinkId)
      .eq('created_by_id', userId)
      .select('video_link_id');
    if (!isNil(error)) return err(new Error(error.message));
    return ok((data ?? []).length > 0);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};
