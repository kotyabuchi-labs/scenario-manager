import type {
  GameSessionRow,
  PublicUserRow,
  ScenarioRow,
  ScenarioSystemRow,
  TagRow,
  UserReviewRow,
  VideoLinkRow,
} from '@/db/helpers';
import type { ReviewRole } from '@/lib/reviewRole';
import type { SessionScheduleRow } from '@/lib/sessionSchedule';

// 基本型
type Scenario = ScenarioRow;
type ScenarioSystem = ScenarioSystemRow;
type Tag = TagRow;
type User = PublicUserRow;
type GameSession = GameSessionRow;
type UserReview = UserReviewRow;
type VideoLink = VideoLinkRow;

// レビュー（ユーザー情報付き）
type ReviewWithUser = UserReview & {
  role: ReviewRole;
  /** 退会した人は null */
  user: Pick<User, 'userId' | 'nickname' | 'userName' | 'image'> | null;
};

// セッション（GM情報・参加者数付き）
type SessionWithKeeper = Pick<
  GameSession,
  'gameSessionId' | 'sessionName' | 'sessionPhase'
> & {
  keeper: Pick<User, 'userId' | 'nickname' | 'image'> | null;
  participantCount: number;
  maxParticipantCount: number | null;
  schedule: SessionScheduleRow | null;
};

// 動画リンク（セッション情報付き）
type VideoLinkWithSession = VideoLink & {
  session: Pick<GameSession, 'gameSessionId'>;
  /** 登録した人。退会した人は null */
  user: Pick<User, 'userId' | 'userName' | 'nickname'> | null;
};

/** 動画を紐づけられる、閲覧者が関わって完了したセッション */
type RegistrableSession = Pick<GameSession, 'gameSessionId' | 'sessionName'> & {
  schedule: SessionScheduleRow | null;
};

// シナリオ詳細（全リレーション込み）
type ScenarioDetail = Scenario & {
  system: ScenarioSystem;
  tags: Tag[];
  avgRating: number | null;
  reviewCount: number;
};

// ユーザーの経験情報
type UserPreference = {
  isLike: boolean;
  isPlayed: boolean;
  isWatched: boolean;
  canKeeper: boolean;
  hadScenario: boolean;
};

/** 一度に読み込むレビューの件数 */
const REVIEW_PAGE_SIZE = 10;

// レビューの並び順
const REVIEW_SORT_OPTIONS = ['newest', 'rating_high', 'rating_low'] as const;
type ReviewSortOption = (typeof REVIEW_SORT_OPTIONS)[number];

/** 続きの読み込みで「ここまで表示した」ことを伝える、最後のレビューの並びの値 */
type ReviewCursor = Pick<UserReview, 'userReviewId' | 'createdAt' | 'rating'>;

/** レビューの一覧の1ページ */
type ReviewPage = {
  reviews: ReviewWithUser[];
  /** 件数だけを取得できなかったときは null */
  totalCount: number | null;
  hasMore: boolean;
};

export { REVIEW_PAGE_SIZE, REVIEW_SORT_OPTIONS };
export type {
  Scenario,
  ScenarioSystem,
  Tag,
  User,
  GameSession,
  UserReview,
  VideoLink,
  ReviewWithUser,
  SessionWithKeeper,
  VideoLinkWithSession,
  RegistrableSession,
  ScenarioDetail,
  UserPreference,
  ReviewSortOption,
  ReviewCursor,
  ReviewPage,
};
