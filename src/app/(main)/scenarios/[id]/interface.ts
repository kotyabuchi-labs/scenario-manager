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
  user: Pick<User, 'userId' | 'nickname' | 'userName' | 'image'>;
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
  user: Pick<User, 'userId' | 'nickname'>;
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

// レビューソートオプション
type ReviewSortOption = 'newest' | 'rating_high' | 'rating_low';

// レビューフィルタオプション
type ReviewFilterOption = 'all' | 'with_rating' | 'hidden';

// ページデータ
type ScenarioDetailPageData = {
  scenario: ScenarioDetail;
  reviews: ReviewWithUser[];
  sessions: SessionWithKeeper[];
  videoLinks: VideoLinkWithSession[];
  userPreference: UserPreference | null;
};

// コンポーネントProps
type ReviewListProps = {
  reviews: ReviewWithUser[];
  currentUserId?: string;
  hiddenReviewIds: string[];
  showHiddenReviews: boolean;
  sortOption: ReviewSortOption;
  onSortChange: (sort: ReviewSortOption) => void;
  onToggleHidden: () => void;
  onHideReview: (reviewId: string) => void;
  onShowReview: (reviewId: string) => void;
};

type SessionCardProps = {
  session: SessionWithKeeper;
};

type VideoCardProps = {
  video: VideoLinkWithSession;
  showSpoiler: boolean;
};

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
  ScenarioDetail,
  UserPreference,
  ReviewSortOption,
  ReviewFilterOption,
  ScenarioDetailPageData,
  ReviewListProps,
  SessionCardProps,
  VideoCardProps,
};
