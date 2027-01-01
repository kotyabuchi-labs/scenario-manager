import { isNil } from 'ramda';
import { z } from 'zod';

import {
  COMMENT_LIMIT_MESSAGE,
  COMMENTS_PER_HOUR,
  DUPLICATE_POST_MESSAGE,
  POST_LIMIT_MESSAGE,
  POSTS_PER_DAY,
} from './limits';
import { VOTE_CLOSED_MESSAGE } from './messages';

import { extractValues, FeedbackCategories, FeedbackStatuses } from '@/db/enum';
import { isUniqueViolation } from '@/db/helpers';
import { idTakenError, userFacingError } from '@/lib/actionFailure';
import { fromEpochMs, getTokyoDayStart } from '@/lib/dateTime';
import { getAppLogger } from '@/lib/logger';
import { getTokyoDate } from '@/lib/sessionSchedule';
import { elementImageKey } from '@/lib/storage/feedbackImageRules';
import { deleteFeedbackImages } from '@/lib/storage/feedbackImages';
import { isScreenshotKey } from '@/lib/storage/feedbackScreenshotRules';
import { isLimitExceeded } from '@/lib/supabase/limitExceeded';
import { createDbClient } from '@/lib/supabase/server';
import { camelCaseKeys, camelCaseRows } from '@/lib/supabase/transform';
import { err, ok, type Result } from '@/types/result';

import type { PostgrestError } from '@supabase/supabase-js';
import type { Database, Tables } from '@/db/types';

type FeedbackCategory = Database['public']['Enums']['feedback_category'];
type FeedbackStatus = Database['public']['Enums']['feedback_status'];
type FeedbackPriority = Database['public']['Enums']['feedback_priority'];
type FeedbackTableRow = Database['public']['Tables']['feedbacks']['Row'];

import type {
  CommentWithUser,
  FeedbackCounts,
  FeedbackElementDetail,
  FeedbackModerationInfo,
  FeedbackPublicDetail,
  FeedbackSearchParams,
  FeedbackSearchResult,
  FeedbackSortOption,
  FeedbackWithUser,
} from './interface';

const logger = getAppLogger(['app', 'feedback']);

/** 利用者に許可された列。運営だけが読む列を含む `*` は、DB が断る */
const FEEDBACK_COLUMNS =
  'feedback_id, user_id, category, title, description, screenshot_url, status, priority, vote_count, comment_count, merged_into_id, resolved_at, created_at, updated_at, app_version';

// --- 型安全マッピング関数 ---
// Supabase join クエリの結果は正確な型が付くが、camelCaseKeys 変換後の
// キー名変換を TypeScript が追跡できないため、アプリケーション型
// （FeedbackWithUser 等）への変換に as unknown as キャストを使用している。
// トレードオフ: 型安全性は犠牲になるが、各マッピング関数が変換の境界を
// 1箇所に集約しており、フィールド追加時の修正箇所が明確になっている。

/** `FEEDBACK_COLUMNS` で取得する行。列を足して一覧に入れ忘れると、変換関数に渡す所で型が合わなくなる */
type FeedbackPublicRow = Omit<
  FeedbackTableRow,
  'admin_note' | 'page_url' | 'browser_info'
>;

/** Supabase行をキャメルケースに変換しFeedbackWithUserとして返す */
const toFeedbackWithUser = (
  row: FeedbackPublicRow & Record<string, unknown>,
  hasVoted: boolean,
): FeedbackWithUser => {
  const camel = camelCaseKeys(row) as Record<string, unknown>;
  return {
    ...camel,
    commentCount: Number(camel.commentCount) || 0,
    hasVoted,
  } as unknown as FeedbackWithUser;
};

/** Supabase行をキャメルケースに変換しCommentWithUserとして返す */
const toCommentWithUser = <T extends Record<string, unknown>>(
  row: T,
): CommentWithUser => camelCaseKeys(row) as unknown as CommentWithUser;

const toScreenshotUrl = (
  key: FeedbackTableRow['screenshot_url'],
): string | null => {
  if (isNil(key)) return null;

  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  return `/api/feedback/screenshots/${encodedKey}`;
};

/** 添えられた要素の行を、画像を取得するための URL を付けて返す */
const toElementDetail = ({
  feedback_id: feedbackId,
  has_image: hasImage,
  ...element
}: Tables<'feedback_elements'>): FeedbackElementDetail => ({
  ...camelCaseKeys(element),
  imageUrl: hasImage ? `/api/feedback/elements/${feedbackId}/image` : null,
});

/** Supabase行をキャメルケースに変換しFeedbackPublicDetailとして返す */
const toFeedbackDetail = (
  row: FeedbackPublicRow & Record<string, unknown>,
  comments: FeedbackPublicDetail['comments'],
  hasVoted: FeedbackPublicDetail['hasVoted'],
  mergedFeedbacks: FeedbackPublicDetail['mergedFeedbacks'],
  statusHistory: FeedbackPublicDetail['statusHistory'],
  element: FeedbackPublicDetail['element'],
): FeedbackPublicDetail => {
  const camel = camelCaseKeys(row) as Record<string, unknown>;
  return {
    ...camel,
    screenshotUrl: toScreenshotUrl(row.screenshot_url),
    comments,
    hasVoted,
    mergedFeedbacks,
    statusHistory,
    element,
  } as unknown as FeedbackPublicDetail;
};

type FeedbackCountRow = Omit<
  Database['public']['Functions']['count_feedbacks_by_category_and_status']['Returns'][number],
  'total'
> & { total: number | string };

const createZeroCounts = <Key extends string>(keys: readonly Key[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<Key, number>;

const aggregateFeedbackCounts = (
  rows: readonly FeedbackCountRow[],
): FeedbackCounts => {
  const counts: FeedbackCounts = {
    byCategory: createZeroCounts(extractValues(FeedbackCategories)),
    byStatus: createZeroCounts(extractValues(FeedbackStatuses)),
    total: 0,
  };

  for (const { category, status, total } of rows) {
    const count = Number(total);
    counts.byCategory[category] += count;
    counts.byStatus[status] += count;
    counts.total += count;
  }

  return counts;
};

/** フィードバック全体の種類別・状態別・合計の件数を取得する。 */
export const getFeedbackCounts = async (): Promise<Result<FeedbackCounts>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase.rpc(
      'count_feedbacks_by_category_and_status',
    );

    if (error) {
      return err(new Error(error.message));
    }

    return ok(aggregateFeedbackCounts(data ?? []));
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * フィードバックを検索する
 */
export const searchFeedbacks = async (
  params: FeedbackSearchParams,
  sort: FeedbackSortOption = 'votes',
  limit = 20,
  offset = 0,
  userId?: string,
): Promise<Result<FeedbackSearchResult>> => {
  try {
    const supabase = await createDbClient();

    let query = supabase
      .from('feedbacks')
      .select(
        `${FEEDBACK_COLUMNS}, user:users!feedbacks_user_id_fkey(user_id, nickname, image)`,
        { count: 'exact' },
      );

    // カテゴリフィルタ
    if (!isNil(params.category) && params.category !== '') {
      query = query.eq('category', params.category as FeedbackCategory);
    }

    // ステータスフィルタ
    if (!isNil(params.statuses) && params.statuses.length > 0) {
      query = query.in('status', params.statuses as FeedbackStatus[]);
    }

    // テキスト検索（タイトル OR 説明）
    if (!isNil(params.q) && params.q.trim() !== '') {
      // ilike のワイルドカード文字 + PostgREST構文文字をエスケープ
      const escaped = params.q
        .replace(/\\/g, '\\\\')
        .replace(/%/g, '\\%')
        .replace(/_/g, '\\_')
        .replace(/"/g, '\\"');
      // ダブルクォートで囲み、カンマ・ピリオドをリテラル扱いにする
      query = query.or(
        `title.ilike."%${escaped}%",description.ilike."%${escaped}%"`,
      );
    }

    // 自分の投稿のみ
    if (params.mine && !isNil(params.userId)) {
      query = query.eq('user_id', params.userId);
    }

    // ソート
    switch (sort) {
      case 'votes':
        query = query.order('vote_count', { ascending: false });
        break;
      case 'newest':
        query = query.order('created_at', { ascending: false });
        break;
      case 'comments':
        query = query.order('comment_count', { ascending: false });
        break;
    }
    query = query
      .order('feedback_id', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      return err(new Error(error.message));
    }

    // 投票済みフラグを一括取得
    let votedIds = new Set<string>();
    if (!isNil(userId) && data && data.length > 0) {
      const feedbackIds = data.map((f) => f.feedback_id);
      const { data: votes, error: votesError } = await supabase
        .from('feedback_votes')
        .select('feedback_id')
        .eq('user_id', userId)
        .in('feedback_id', feedbackIds);

      if (votesError) return err(new Error(votesError.message));

      if (votes) {
        votedIds = new Set(votes.map((v) => v.feedback_id));
      }
    }

    const feedbacks: FeedbackWithUser[] = (data ?? []).map((row) =>
      toFeedbackWithUser(row, votedIds.has(row.feedback_id)),
    );

    return ok({
      feedbacks,
      totalCount: count ?? 0,
    });
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/**
 * フィードバックをIDで取得する
 */
export const getFeedbackById = async (
  id: string,
  userId?: string,
): Promise<Result<FeedbackPublicDetail | null>> => {
  try {
    const supabase = await createDbClient();

    const { data, error } = await supabase
      .from('feedbacks')
      .select(
        `${FEEDBACK_COLUMNS}, user:users!feedbacks_user_id_fkey(user_id, nickname, image), status_history:feedback_status_history(status, changed_at), element:feedback_elements(*)`,
      )
      .order('changed_at', {
        ascending: true,
        referencedTable: 'status_history',
      })
      .eq('feedback_id', id)
      .maybeSingle();

    if (error) {
      return err(new Error(error.message));
    }

    if (isNil(data)) {
      return ok(null);
    }

    // コメント・投票済みフラグ・統合元の投稿を並列取得
    const [commentsResult, voteResult, mergedResult] = await Promise.all([
      supabase
        .from('feedback_comments')
        .select(
          '*, user:users!feedback_comments_user_id_fkey(user_id, nickname, image)',
        )
        .eq('feedback_id', id)
        .order('created_at', { ascending: true }),
      !isNil(userId)
        ? supabase
            .from('feedback_votes')
            .select('feedback_id')
            .eq('feedback_id', id)
            .eq('user_id', userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from('feedbacks')
        .select('feedback_id, title, status, created_at')
        .eq('merged_into_id', id)
        .order('created_at', { ascending: true }),
    ]);

    // 一部だけ取得できなくても、残りは見せる
    for (const { error } of [commentsResult, voteResult, mergedResult]) {
      if (!isNil(error)) {
        logger.error`フィードバックの詳細の一部を取得できませんでした（feedbackId: ${id}）: ${error}`;
      }
    }
    const comments = commentsResult.data?.map(toCommentWithUser) ?? null;
    const hasVoted = isNil(voteResult.error) ? !isNil(voteResult.data) : null;
    const mergedFeedbacks = isNil(mergedResult.data)
      ? null
      : camelCaseRows(mergedResult.data);

    const { status_history, element, ...feedback } = data;
    return ok(
      toFeedbackDetail(
        feedback,
        comments,
        hasVoted,
        mergedFeedbacks,
        camelCaseRows(status_history),
        // 運営以外には、DB が要素の行を返さない
        isNil(element) ? null : toElementDetail(element),
      ),
    );
  } catch (e) {
    return err(e instanceof Error ? e : new Error('Unknown error'));
  }
};

/** 運営だけが読む項目を取得する。運営でない人と、存在しない投稿には null を返す。 */
export const getFeedbackModerationInfo = async (
  feedbackId: string,
): Promise<Result<FeedbackModerationInfo | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .rpc(
        'get_feedback_moderation_info',
        { p_feedback_id: feedbackId },
        { get: true },
      )
      .maybeSingle();
    if (!isNil(error)) throw error;
    return ok(isNil(data) ? null : camelCaseKeys(data));
  } catch (error) {
    logger.error`運営だけが読む項目を取得できませんでした（feedbackId: ${feedbackId}）: ${error}`;
    return err(new Error('運営だけが読む項目を取得できませんでした'));
  }
};

/** 対応が終わった投稿は DB のトリガー `guard_feedback_votes` が 42501 で断る。本人の票だけを書くので、ほかの理由では 42501 にならない */
const toVoteError = ({ code, message }: PostgrestError) =>
  code === '42501' ? userFacingError(VOTE_CLOSED_MESSAGE) : new Error(message);

/** 投票しているかどうかを、送られた状態にする。既にその状態なら何も変わらない。 */
export const setFeedbackVote = async (
  feedbackId: string,
  userId: string,
  hasVoted: boolean,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const votes = supabase.from('feedback_votes');
    const vote = { feedback_id: feedbackId, user_id: userId };
    const { error } = await (hasVoted
      ? votes.upsert(vote, {
          onConflict: 'feedback_id,user_id',
          ignoreDuplicates: true,
        })
      : votes.delete().match(vote));
    return isNil(error) ? ok(undefined) : err(toVoteError(error));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('投票を処理できませんでした'),
    );
  }
};

/** コメントを書いた利用者の ID を調べる。コメントが無ければ null を返す。 */
export const getCommentAuthorId = async (
  commentId: string,
): Promise<Result<string | null>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('feedback_comments')
      .select('user_id')
      .eq('comment_id', commentId)
      .maybeSingle();
    return isNil(error)
      ? ok(data?.user_id ?? null)
      : err(new Error(error.message));
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('コメントを確認できませんでした'),
    );
  }
};

/**
 * コメントを作成する。
 * 同じ ID の本人のコメントがあれば、応答が途切れて送り直されたものなので、作成済みとして成功にする。
 */
export const createFeedbackComment = async (
  commentId: string,
  feedbackId: string,
  userId: string,
  content: string,
  isOfficial: boolean,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    const { error } = await supabase.from('feedback_comments').insert({
      comment_id: commentId,
      feedback_id: feedbackId,
      user_id: userId,
      content,
      is_official: isOfficial,
    });

    if (isNil(error)) return ok(undefined);
    const isIdTaken = isUniqueViolation(error, 'feedback_comments_pkey');
    if (!isIdTaken && !isLimitExceeded(error))
      return err(new Error(error.message));

    // 上限は行を足す前に数えるので、途切れた1回目で上限に達していると、ID の重なりより先に断られる
    const author = await getCommentAuthorId(commentId);
    if (!author.success) return author;
    if (author.data === userId) return ok(undefined);
    return err(
      isIdTaken ? idTakenError() : userFacingError(COMMENT_LIMIT_MESSAGE),
    );
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('コメントを作成できませんでした'),
    );
  }
};

/**
 * ステータスを更新する
 */
export const updateFeedbackStatus = async (
  feedbackId: string,
  status: FeedbackStatus,
  priority?: FeedbackPriority | null,
  adminNote?: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    const updateData: Database['public']['Tables']['feedbacks']['Update'] = {
      status,
    };
    if (priority !== undefined) {
      updateData.priority = priority;
    }
    if (!isNil(adminNote)) {
      updateData.admin_note = adminNote;
    }
    let previousStatus: FeedbackStatus | undefined;
    if (status === 'DONE') {
      const { data, error } = await supabase
        .from('feedbacks')
        .select('status')
        .eq('feedback_id', feedbackId)
        .maybeSingle();
      if (error) return err(new Error(error.message));
      if (isNil(data)) {
        return err(new Error('フィードバックが見つかりません'));
      }
      previousStatus = data.status;
      if (previousStatus !== 'DONE') {
        updateData.resolved_at = new Date().toISOString();
      }
    }

    const update = supabase
      .from('feedbacks')
      .update(updateData)
      .eq('feedback_id', feedbackId);
    // 同時更新で完了日時を上書きしないよう、読み取った状態を更新条件にする。
    const query = isNil(previousStatus)
      ? update
      : update.eq('status', previousStatus);

    const { data, error } = await query.select('feedback_id');
    if (error) {
      return err(new Error(error.message));
    }
    if (isNil(data) || data.length === 0) {
      return err(new Error('フィードバックを更新できませんでした'));
    }

    return ok(undefined);
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('ステータスを更新できませんでした'),
    );
  }
};

/** キーを参照しているフィードバックがあるかを確認する。 */
export const isScreenshotKeyReferenced = async (
  key: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('feedbacks')
      .select('feedback_id')
      .eq('screenshot_url', key)
      .limit(1);
    if (!isNil(error)) throw error;
    return ok(!isNil(data) && data.length > 0);
  } catch (error) {
    logger.error`スクリーンショットの参照を確認できませんでした: ${error}`;
    return err(new Error('スクリーンショットの参照を確認できませんでした'));
  }
};

/**
 * 投稿に、保存済みの要素の画像があるか。
 * 要素の行は RLS で運営だけが読めるので、運営以外には無いと答える。画像を見せる相手も、このポリシーで決まる。
 */
export const hasElementImage = async (
  feedbackId: string,
): Promise<Result<boolean>> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('feedback_elements')
      .select('has_image')
      .eq('feedback_id', feedbackId)
      .maybeSingle();
    if (!isNil(error)) throw error;
    return ok(data?.has_image ?? false);
  } catch (error) {
    logger.error`要素の画像の有無を確認できませんでした（feedbackId: ${feedbackId}）: ${error}`;
    return err(new Error('要素の画像を確認できませんでした'));
  }
};

/**
 * 投稿に付いた画像のキーを集める。
 * 要素の行は投稿者には読めないので、画像の有無を見ずに、投稿の ID から決まるキーを必ず入れる。
 */
const collectImageKeys = (
  feedbackId: string,
  screenshotKey: string | null,
): string[] => {
  const keys = [elementImageKey(feedbackId)];
  if (isNil(screenshotKey)) return keys;
  // screenshot_url は投稿者が DB に直接書ける。ほかの投稿の要素の画像などを指していたら消さない。
  // ほかの投稿のスクリーンショットは一意索引で指せないので、参照が残っていないかは確かめない
  if (!isScreenshotKey(screenshotKey)) {
    logger.warn`スクリーンショットのキーの形が正しくないため、画像を消しません（feedbackId: ${feedbackId}）`;
    return keys;
  }
  return [...keys, screenshotKey];
};

/**
 * フィードバックを削除する（投稿者本人 & ステータス NEW のみ）
 */
export const deleteFeedback = async (
  feedbackId: string,
  userId: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    // 投稿者本人 & ステータス NEW のみ削除可能
    const { data: feedback, error: readError } = await supabase
      .from('feedbacks')
      .select('user_id, status, screenshot_url')
      .eq('feedback_id', feedbackId)
      .maybeSingle();

    if (!isNil(readError)) return err(new Error(readError.message));
    if (isNil(feedback))
      return err(userFacingError('フィードバックが見つかりません'));
    if (feedback.user_id !== userId)
      return err(userFacingError('削除権限がありません'));
    if (feedback.status !== 'NEW')
      return err(userFacingError('受付中のフィードバックのみ削除できます'));

    // 画像を先に消す。投稿を先に消すと、画像を消せなかったときに、残った画像をたどれなくなる
    const images = await deleteFeedbackImages(
      collectImageKeys(feedbackId, feedback.screenshot_url),
    );
    if (!images.success) return images;

    // この間に状態が変わっていたら DB が消させず、画像の無い投稿が残る。投票・コメント・要素などは一緒に消える
    const { data: deletedFeedback, error } = await supabase
      .from('feedbacks')
      .delete()
      .eq('feedback_id', feedbackId)
      .eq('user_id', userId)
      .select('feedback_id')
      .maybeSingle();

    if (!isNil(error)) return err(new Error(error.message));
    if (isNil(deletedFeedback)) {
      return err(new Error('フィードバックを削除できませんでした'));
    }
    return ok(undefined);
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('フィードバックを削除できませんでした'),
    );
  }
};

/**
 * 運営がフィードバックを削除し、理由と元の内容を記録に残す（状態と投稿者を問わない）。
 */
export const deleteFeedbackAsModerator = async (
  feedbackId: string,
  reason: string,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();
    const { data: feedback, error: readError } = await supabase
      .from('feedbacks')
      .select('screenshot_url')
      .eq('feedback_id', feedbackId)
      .maybeSingle();

    if (!isNil(readError)) return err(new Error(readError.message));
    if (isNil(feedback))
      return err(userFacingError('フィードバックが見つかりません'));

    // 画像を先に消す理由は deleteFeedback と同じ
    const images = await deleteFeedbackImages(
      collectImageKeys(feedbackId, feedback.screenshot_url),
    );
    if (!images.success) return images;

    const { error } = await supabase.rpc('delete_feedback_as_moderator', {
      p_feedback_id: feedbackId,
      p_reason: reason,
    });
    return isNil(error) ? ok(undefined) : err(new Error(error.message));
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('フィードバックを削除できませんでした'),
    );
  }
};

const NOT_EDITABLE_MESSAGE =
  '受付中または検討中のフィードバックのみ編集できます';
/** 権限が足りないときの PostgreSQL のエラーコード */
const INSUFFICIENT_PRIVILEGE = '42501';

/**
 * フィードバックを更新する（投稿者本人 & ステータス NEW/TRIAGED のみ）。
 * 応答が届かずに送り直したとき（isResend）は、編集できない状態に変わっていても、同じ内容が保存されていれば成功とする。
 */
export const updateFeedback = async (
  feedbackId: string,
  userId: string,
  data: { category: string; title: string; description: string },
  isResend: boolean,
): Promise<Result<void>> => {
  try {
    const supabase = await createDbClient();

    // 投稿者本人 & ステータス NEW/TRIAGED のみ編集可能
    const { data: feedback } = await supabase
      .from('feedbacks')
      .select('user_id, status, category, title, description')
      .eq('feedback_id', feedbackId)
      .maybeSingle();

    if (isNil(feedback))
      return err(userFacingError('フィードバックが見つかりません'));
    if (feedback.user_id !== userId)
      return err(userFacingError('編集権限がありません'));
    // 途切れた1回目で保存できている。もう一度書くと、そのあと運営が変えた状態を NEW に戻してしまう
    const isSaved =
      feedback.category === data.category &&
      feedback.title === data.title &&
      feedback.description === data.description;
    if (isResend && isSaved) return ok(undefined);
    if (feedback.status !== 'NEW' && feedback.status !== 'TRIAGED')
      return err(userFacingError(NOT_EDITABLE_MESSAGE));

    // TRIAGED で編集した場合は NEW にリセット
    const newStatus = feedback.status === 'TRIAGED' ? 'NEW' : feedback.status;

    const { error } = await supabase
      .from('feedbacks')
      .update({
        category: data.category as FeedbackCategory,
        title: data.title,
        description: data.description,
        status: newStatus as FeedbackStatus,
      })
      .eq('feedback_id', feedbackId);

    // 上で投稿者と状態を確かめたあとに状態が変わると、DB が断る
    if (error?.code === INSUFFICIENT_PRIVILEGE) {
      logger.warn`フィードバックの更新を DB が断りました: ${error}`;
      return err(userFacingError(NOT_EDITABLE_MESSAGE));
    }
    if (error) return err(new Error(error.message));
    return ok(undefined);
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('フィードバックを更新できませんでした'),
    );
  }
};

/** 直前の投稿とほぼ同じ内容の投稿を断るときの、DB のエラーコード */
const DUPLICATE_POST = 'PT409';

/** エラーの詳細に添えられた、直前の投稿 */
const previousPostSchema = z
  .string()
  .transform((details) => JSON.parse(details))
  .pipe(z.object({ feedbackId: z.string(), title: z.string() }));

/** 直前の投稿とほぼ同じ内容で受け付けられなかったこと */
export type DuplicatePost = {
  message: string;
  previousPost: z.infer<typeof previousPostSchema>;
};

/** 投稿と、付いていれば要素を、1つのトランザクションで保存する。 */
export const createFeedback = async (
  args: Database['public']['Functions']['create_feedback']['Args'],
): Promise<Result<void, Error | DuplicatePost>> => {
  try {
    const supabase = await createDbClient();
    const { error } = await supabase.rpc('create_feedback', args);
    if (isNil(error)) return ok(undefined);
    if (isLimitExceeded(error)) return err(userFacingError(POST_LIMIT_MESSAGE));
    if (error.code === DUPLICATE_POST) {
      return err({
        message: DUPLICATE_POST_MESSAGE,
        previousPost: previousPostSchema.parse(error.details),
      });
    }
    return err(new Error(error.message));
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('フィードバックを保存できませんでした'),
    );
  }
};

/** 保存されている投稿の、投稿者とスクリーンショットを調べる。投稿が無ければ null を返す。 */
export const getSavedFeedback = async (
  feedbackId: string,
): Promise<
  Result<Pick<Tables<'feedbacks'>, 'user_id' | 'screenshot_url'> | null>
> => {
  try {
    const supabase = await createDbClient();
    const { data, error } = await supabase
      .from('feedbacks')
      .select('user_id, screenshot_url')
      .eq('feedback_id', feedbackId)
      .maybeSingle();
    return isNil(error) ? ok(data) : err(new Error(error.message));
  } catch (e) {
    return err(
      e instanceof Error
        ? e
        : new Error('フィードバックを確認できませんでした'),
    );
  }
};

/**
 * フィードバック投稿のレート制限チェック（DB方式: 日本時間の1日に10件）
 */
export const checkFeedbackRateLimit = async (
  userId: string,
): Promise<Result<{ isLimited: boolean; remaining: number }>> => {
  try {
    const supabase = await createDbClient();
    const startOfToday = getTokyoDayStart(getTokyoDate());

    const { count, error, status } = await supabase
      .from('feedbacks')
      .select('feedback_id', { count: 'exact' })
      .limit(0)
      .eq('user_id', userId)
      .gte('created_at', startOfToday);

    // 応答の本文が空の失敗では message も空になるので、status を添える
    if (!isNil(error)) return err(new Error(`${status} ${error.message}`));
    if (isNil(count)) return err(new Error('投稿の件数を取得できませんでした'));

    return ok({
      isLimited: count >= POSTS_PER_DAY,
      remaining: Math.max(0, POSTS_PER_DAY - count),
    });
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('レート制限を確認できませんでした'),
    );
  }
};

/**
 * コメント投稿のレート制限チェック（DB方式: 1時間20件）
 */
export const checkCommentRateLimit = async (
  userId: string,
): Promise<Result<{ isLimited: boolean; remaining: number }>> => {
  try {
    const supabase = await createDbClient();
    const oneHourAgo = fromEpochMs(Date.now() - 60 * 60 * 1000).toISOString();

    const { count, error, status } = await supabase
      .from('feedback_comments')
      .select('comment_id', { count: 'exact' })
      .limit(0)
      .eq('user_id', userId)
      .gte('created_at', oneHourAgo);

    // 応答の本文が空の失敗では message も空になるので、status を添える
    if (!isNil(error)) return err(new Error(`${status} ${error.message}`));
    if (isNil(count)) {
      return err(new Error('コメントの件数を取得できませんでした'));
    }

    return ok({
      isLimited: count >= COMMENTS_PER_HOUR,
      remaining: Math.max(0, COMMENTS_PER_HOUR - count),
    });
  } catch (e) {
    return err(
      e instanceof Error ? e : new Error('レート制限を確認できませんでした'),
    );
  }
};
