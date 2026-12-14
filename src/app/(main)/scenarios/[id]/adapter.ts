import { isNil } from 'ramda';
import { ulid } from 'ulid';

import { ParticipantStatuses } from '@/db/enum';
import { getReviewRole } from '@/lib/reviewRole';
import { toSessionSchedule } from '@/lib/sessionSchedule';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type {
  ReviewSortOption,
  ReviewWithUser,
  ScenarioDetail,
  SessionWithKeeper,
  UserPreference,
  UserReview,
  VideoLinkWithSession,
} from './interface';
import type { CreateReviewInput, UpdateReviewInput } from './schema';

/** シナリオのレビュー件数と平均評価を取得する。 */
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
    const reviewCount = reviews.length;
    const avgRating =
      reviewCount > 0
        ? reviews.reduce((sum, review) => sum + (review.rating ?? 0), 0) /
          reviewCount
        : null;
    return ok({ reviewCount, avgRating });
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

/**
 * シナリオのレビュー一覧を取得する
 */
export const getScenarioReviews = async (
  scenarioId: string,
  sort: ReviewSortOption = 'newest',
  limit = 10,
  offset = 0,
): Promise<Result<{ reviews: ReviewWithUser[]; totalCount: number }>> => {
  try {
    const supabase = await createDbClient();

    // 件数取得
    const { count } = await supabase
      .from('user_reviews')
      .select('user_review_id', { count: 'exact', head: true })
      .eq('scenario_id', scenarioId);

    const totalCount = count ?? 0;

    // ソート順
    const orderColumn =
      sort === 'rating_high' || sort === 'rating_low' ? 'rating' : 'created_at';
    const ascending = sort === 'rating_low';

    // レビュー取得（ユーザーとセッションの情報を含む）
    const { data, error } = await supabase
      .from('user_reviews')
      .select(
        '*, user:users(user_id, nickname, user_name, image), session:game_sessions(keeper_id)',
      )
      .eq('scenario_id', scenarioId)
      .order(orderColumn, { ascending })
      .range(offset, offset + limit - 1);

    if (error) {
      return err(new Error(error.message));
    }

    return ok({
      reviews: (data ?? []).map(({ session, ...review }): ReviewWithUser => {
        return {
          ...camelCaseKeys(review),
          role: getReviewRole(review.user_id, session),
        };
      }),
      totalCount,
    });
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
        viewer:session_participants()
      `)
      .eq('scenario_id', scenarioId)
      .neq('session_phase', 'CANCELLED');

    if (isNil(viewerUserId)) {
      query.eq('visibility', 'PUBLIC');
    } else {
      // viewer は公開判定のためだけの埋め込み（列は取らない）。閲覧者本人の、参加をやめていない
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
        (participant) => participant.participant_type === 'KEEPER',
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
        schedule:
          toSessionSchedule(
            [],
            session.schedule_date ?? session.scheduled_at,
          )[0] ?? null,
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
        '*, session:game_sessions(game_session_id), user:users(user_id, nickname)',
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

/**
 * Supabase Auth UIDでユーザーを取得する
 */
export const getUserByAuthUserId = async (
  authUserId: string,
): Promise<Result<{ userId: string } | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('users')
      .select('user_id')
      .eq('auth_user_id', authUserId)
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    return ok(data ? { userId: data.user_id } : null);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * 指定されたお気に入り状態を保存する。
 */
export const setFavorite = async (
  scenarioId: string,
  userId: string,
  isFavorite: boolean,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();

    const { data: inserted, error: insertError } = await supabase
      .from('user_scenario_preferences')
      .upsert(
        {
          scenario_id: scenarioId,
          user_id: userId,
          is_like: isFavorite,
          is_played: false,
          is_watched: false,
          can_keeper: false,
          had_scenario: false,
        },
        { onConflict: 'scenario_id,user_id', ignoreDuplicates: true },
      )
      .select('scenario_id');

    if (insertError) return err(new Error(insertError.message));
    if (inserted?.length) return ok(isFavorite);

    // 既存レコードでは他の設定を保持するため、お気に入りだけを更新する。
    const { error } = await supabase
      .from('user_scenario_preferences')
      .update({ is_like: isFavorite })
      .eq('scenario_id', scenarioId)
      .eq('user_id', userId);

    return error ? err(new Error(error.message)) : ok(isFavorite);
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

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
 * レビューを作成する
 */
export const createReview = async (
  input: CreateReviewInput,
  userId: string,
): Promise<Result<{ userReviewId: string }>> => {
  try {
    const supabase = await createDbClient();
    const userReviewId = ulid();

    const { error } = await supabase.from('user_reviews').insert({
      user_review_id: userReviewId,
      user_id: userId,
      scenario_id: input.scenarioId,
      session_id: input.sessionId ?? null,
      rating: input.rating ?? null,
      open_comment: input.openComment ?? null,
      spoiler_comment: input.spoilerComment ?? null,
    });

    if (error) {
      return err(new Error('Failed to create review'));
    }

    return ok({ userReviewId });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * レビューを更新する
 */
export const updateReview = async (
  reviewId: string,
  input: UpdateReviewInput,
  userId: string,
): Promise<Result<UserReview | null>> => {
  try {
    const supabase = await createDbClient();

    const { data: updated, error } = await supabase
      .from('user_reviews')
      .update({
        rating: input.rating ?? null,
        open_comment: input.openComment ?? null,
        spoiler_comment: input.spoilerComment ?? null,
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
