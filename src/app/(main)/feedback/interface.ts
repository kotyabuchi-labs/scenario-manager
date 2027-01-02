import type { FeedbackCommentRow, FeedbackRow, UserRow } from '@/db/helpers';
import type { Enums, Tables } from '@/db/types';
import type { CamelCaseKeys } from '@/lib/supabase/transform';

/** 一覧・詳細で表示する最小限の利用者の情報。退会した人は null */
type FeedbackUser = Pick<UserRow, 'userId' | 'nickname' | 'image'> | null;

/** 運営だけが読む項目。DB も運営だけに返す。 */
type FeedbackModerationInfo = Pick<
  FeedbackRow,
  'adminNote' | 'pageUrl' | 'browserInfo'
>;

// 一覧カード用
type FeedbackWithUser = Omit<FeedbackRow, keyof FeedbackModerationInfo> & {
  user: FeedbackUser;
  commentCount: number;
  hasVoted: boolean;
};

// コメント + ユーザー情報
type CommentWithUser = FeedbackCommentRow & {
  user: FeedbackUser;
};

type MergedFeedback = Pick<
  FeedbackRow,
  'feedbackId' | 'title' | 'status' | 'createdAt'
>;

/** 投稿に添えられた画面の要素。運営だけが読める。 */
type FeedbackElementDetail = Omit<
  CamelCaseKeys<Tables<'feedback_elements'>>,
  'feedbackId' | 'hasImage'
> & {
  /** 選んだ時点の見た目を取得するための認証付きURL。画像が無い場合は null。 */
  imageUrl: string | null;
};

type FeedbackStatusHistory = CamelCaseKeys<
  Pick<Tables<'feedback_status_history'>, 'status' | 'changed_at'>
>;

/** 詳細のうち、ログイン中の利用者ならだれでも DB から読める部分。 */
type FeedbackPublicDetail = Omit<
  FeedbackRow,
  'screenshotUrl' | keyof FeedbackModerationInfo
> & {
  /** 添付を取得するための認証付きURL。添付がない場合は null。 */
  screenshotUrl: string | null;
  user: FeedbackUser;
  /** 取得できなかったときは null。 */
  comments: CommentWithUser[] | null;
  /** 取得できなかったときは null。 */
  hasVoted: boolean | null;
  /** 取得できなかったときは null。 */
  mergedFeedbacks: MergedFeedback[] | null;
  statusHistory: FeedbackStatusHistory[];
  /** 運営以外に渡すとき、添えられていないときは null。 */
  element: FeedbackElementDetail | null;
};

/** 詳細用。運営だけが読む項目は、運営以外に渡すときは null。 */
type FeedbackDetail = FeedbackPublicDetail & FeedbackModerationInfo;

// 検索結果
type FeedbackSearchResult = {
  feedbacks: FeedbackWithUser[];
  totalCount: number;
};

type FeedbackSearchResponse = FeedbackSearchResult & {
  userId: string;
};

type FeedbackCounts = {
  byCategory: Record<Enums<'feedback_category'>, number>;
  byStatus: Record<Enums<'feedback_status'>, number>;
  total: number;
};

// ソートオプション
type FeedbackSortOption = 'votes' | 'newest' | 'comments';

// 検索パラメータ
type FeedbackSearchParams = {
  category?: string;
  statuses?: string[];
  q?: string;
  mine?: boolean;
  userId?: string;
};

export type {
  FeedbackUser,
  FeedbackWithUser,
  CommentWithUser,
  FeedbackDetail,
  FeedbackPublicDetail,
  FeedbackElementDetail,
  FeedbackModerationInfo,
  MergedFeedback,
  FeedbackSearchResult,
  FeedbackSearchResponse,
  FeedbackCounts,
  FeedbackSortOption,
  FeedbackSearchParams,
};
