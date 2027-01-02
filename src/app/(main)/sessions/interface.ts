import type {
  GameScheduleTimeBlockRow,
  GameSessionRow,
  PublicUserRow,
  ScenarioRow,
  ScenarioSystemRow,
  SessionAvailabilityTimeBlockRow,
  SessionLinkRow,
  SessionParticipantRow,
} from '@/db/helpers';
import type { Database } from '@/db/types';
import type {
  OthersChannelTemplate,
  OwnChannelTemplate,
} from '@/lib/channelTemplates/templateChoices';
import type { RecruitmentCardSession } from '@/lib/recruitmentCard';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type {
  BotPermissionCheck,
  GuildChoicesPage,
  MissingMembers,
} from '@/workers/discord-bot/channels/types';
import type { PublicSearchPhase } from './publicSearchPhases';

// 基本型
type GameSession = GameSessionRow;
type GameScheduleTimeBlock = GameScheduleTimeBlockRow;
type Scenario = ScenarioRow;
type ScenarioSystem = ScenarioSystemRow;
type SessionParticipant = SessionParticipantRow;
type User = PublicUserRow;
type SessionLink = SessionLinkRow;

type NextUpcomingSession = Pick<
  GameSession,
  'gameSessionId' | 'sessionName'
> & {
  /** JST の ISO 日時。開催時刻が無い場合は YYYY-MM-DD。 */
  startsAt: string;
  /** リクエスト時点の日本時間の日付（YYYY-MM-DD）。 */
  today: string;
};

/** 詳細の作成者と GM。退会した人は userName が null */
type SessionUserRef = Pick<User, 'userId'> & {
  userName: User['userName'] | null;
};

/** 参加者の表示に使う利用者の情報。退会した人は null */
type ParticipantUser = Pick<
  User,
  'userId' | 'userName' | 'nickname' | 'image'
> | null;

// 参加者（ユーザー情報付き）
type ParticipantWithUser = Omit<
  SessionParticipant,
  'applicationMessage' | 'withdrawalReason'
> & {
  /** 担当する PC 番号。進行役と本人以外には、割り当てがあっても null */
  playerSlot: number | null;
  user: ParticipantUser;
};

// タイムラインイベント。date は出来事が発生した日時。
type TimelineEvent = {
  type: 'created' | 'applied' | 'approved' | 'date_confirmed' | 'completed';
  date: string;
  actor?: Pick<User, 'userId'>;
  description: string;
};

// セッション詳細ページ用の統合型。GMメモは主催者以外には null、キャラシの URL は主催者と本人以外には null。結果と振り返りは履歴の詳細だけが読む。
type SessionDetail = Omit<
  GameSession,
  | 'completionNote'
  | 'cancelReason'
  | 'creatorRemovedAt'
  | 'recapResult'
  | 'recapBody'
> & {
  scenario:
    | (Scenario & {
        system: ScenarioSystem;
      })
    | null;
  scheduleTimeBlocks: GameScheduleTimeBlock[];
  participants: ParticipantWithUser[];
  links: SessionLink[];
  keeper: SessionUserRef | null;
  creator: SessionUserRef;
};

// セッション（リレーション込み）
// クライアントへ渡せる詳細列。管理者のみメモを追加する。
type SessionDetailView = Pick<
  GameSession,
  | 'gameSessionId'
  | 'sessionName'
  | 'sessionPhase'
  | 'schedulePhase'
  | 'scheduleDate'
  | 'sessionDescription'
  | 'isBeginnerFriendly'
  | 'visibility'
  | 'maxParticipantCount'
  | 'remainingSeatCount'
  | 'tools'
  | 'managerIds'
  | 'createdAt'
  | 'updatedAt'
> & {
  sessionMemo?: GameSession['sessionMemo'];
  scenario:
    | (Pick<Scenario, 'scenarioId' | 'name' | 'minPlaytime' | 'maxPlaytime'> & {
        system: Pick<ScenarioSystem, 'name' | 'color'> | null;
      })
    | null;
  /** 確定している日程。再調整中は、残した遊んだ日を含めない */
  scheduleTimeBlocks: Pick<
    GameScheduleTimeBlock,
    'gameScheduleTimeBlockId' | 'startAt' | 'endAt'
  >[];
  participants: SessionParticipantView[];
  links: SessionLink[];
  keeper: SessionUserRef | null;
  creator: SessionUserRef;
};

type SessionParticipantView = Pick<
  SessionParticipant,
  | 'userId'
  | 'participantType'
  | 'participantStatus'
  | 'characterSheetUrl'
  | 'hasCharacterSheet'
> & {
  playerSlot: number | null;
  user: ParticipantUser;
};

type CalendarScenario = Pick<Scenario, 'name'> & {
  system: Pick<ScenarioSystem, 'name'> | null;
};

type ListScenario = Pick<Scenario, 'name' | 'minPlaytime' | 'maxPlaytime'> & {
  system: Pick<ScenarioSystem, 'name' | 'color'> | null;
};

// 自分のセッション（役割付き）
type MySessionWithRole<TScenario extends CalendarScenario = ListScenario> =
  Pick<
    GameSession,
    | 'gameSessionId'
    | 'sessionName'
    | 'sessionPhase'
    | 'schedulePhase'
    | 'scheduleDate'
    | 'scenarioId'
    | 'createdAt'
    | 'maxParticipantCount'
  > & {
    scenario: TScenario | null;
    scheduleTimeBlocks: Pick<GameScheduleTimeBlock, 'startAt' | 'endAt'>[];
    confirmedCount: number;
    myRole: SessionParticipant['participantType'] | null;
    isHost: boolean;
    isOrganizer: boolean;
    myParticipantStatus: SessionParticipant['participantStatus'] | null;
  };

type HistorySession = MySessionWithRole & {
  participants: Pick<User, 'userId' | 'nickname' | 'image'>[];
  durationMinutes: number | null;
};

type HistoryEntry = Pick<
  HistorySession,
  'scheduleDate' | 'isHost' | 'isOrganizer' | 'myParticipantStatus'
> & {
  id: GameSession['gameSessionId'];
  role: NonNullable<HistorySession['myRole']> | 'host';
  phase: GameSession['sessionPhase'];
  systemId: ScenarioSystem['systemId'] | null;
  systemName: ScenarioSystem['name'] | null;
  keeperId: GameSession['keeperId'];
};

type HistoryOverviewSessionDetails = {
  blocks: Pick<GameScheduleTimeBlock, 'startAt' | 'endAt'>[];
  confirmedUserIds: SessionParticipant['userId'][];
};

type HistoryOverview = {
  year: number;
  summary: {
    sessionCount: number;
    keeperCount: number;
    playMinutes: number;
    companionCount: number;
  };
  facets: {
    roles: Record<RoleFilterValue, number>;
    statuses: Record<StatusFilterValue, number>;
    systems: {
      systemId: ScenarioSystem['systemId'];
      name: ScenarioSystem['name'];
      count: number;
    }[];
  };
};

type UpcomingSession = MySessionWithRole & {
  pendingApplicationCount: number;
  hasAvailabilitySubmission: boolean;
  actionLabel: '詳細を見る' | '申請を確認' | 'スケジュールを提出' | '承認待ち';
};

/** コンパクト行とラベルの表示に必要なセッション情報。 */
type SessionCompactRowSession = Pick<
  UpcomingSession,
  | 'gameSessionId'
  | 'sessionName'
  | 'sessionPhase'
  | 'scheduleDate'
  | 'scheduleTimeBlocks'
  | 'myRole'
  | 'isOrganizer'
> &
  Pick<CalendarSession, 'scenario'> &
  Partial<Pick<UpcomingSession, 'actionLabel'>>;

// 公開セッション（ネタバレ保護）
type PublicSession = RecruitmentCardSession & {
  gameSessionId: string;
  scenarioId: string;
  schedulePhase: string | null;
  participantCount: number;
  createdAt: string;
};

// 表示形式
type ViewType = 'list' | 'calendar';

// ソートオプション（公開卓）
type PublicSortOption = 'date_asc' | 'created_desc' | 'seats_desc';

// ソートオプション（参加予定）
type UpcomingSortOption = 'date_asc' | 'created_desc';

// ソートオプション（履歴）
type HistorySortOption = 'date_desc' | 'date_asc';

// 役割フィルタ（複数選択）
type RoleFilterValue = 'keeper' | 'player' | 'spectator';

// ステータスフィルタ（複数選択）
type StatusFilterValue = 'completed' | 'cancelled';

// セッションフェーズ（Supabase生成型から導出: SSoT）
type SessionPhase = Database['public']['Enums']['session_phase'];

// 公開卓検索パラメータ
type PublicSearchParams = {
  keeperId?: GameSessionRow['keeperId'];
  /** この利用者がフォローしている人が主催する募集に絞る */
  followerId?: string;
  systemIds?: string[];
  phases?: PublicSearchPhase[];
  /** 開催日の範囲。日本時間の日付を、その日の UTC 0時の Date で持つ */
  dateFrom?: Date;
  dateTo?: Date;
  scenarioName?: string;
};

// 検索結果
type SearchResult<T> = {
  sessions: T[];
  totalCount: number;
};

/** 日程未確定のページでは、同じ範囲に含まれる募集中の総数も返す。 */
type UpcomingSessionPage = SearchResult<UpcomingSession> & {
  recruitingCount?: number;
};

// 公開卓検索結果
type PublicSearchResult = SearchResult<PublicSession> & {
  /** 開催日で絞った最初のページだけが持つ、同じ条件で日程が未定の募集の件数 */
  undatedCount?: number;
};

// カレンダー用データ
type CalendarSession = Pick<
  MySessionWithRole<CalendarScenario>,
  | 'gameSessionId'
  | 'sessionName'
  | 'sessionPhase'
  | 'schedulePhase'
  | 'scheduleDate'
  | 'scenario'
  | 'scheduleTimeBlocks'
  | 'myRole'
  | 'isOrganizer'
  | 'isHost'
>;

type CalendarData = {
  sessions: CalendarSession[];
};

type CalendarAvailabilityBlock = Pick<
  CalendarSession,
  'gameSessionId' | 'sessionName'
> &
  Pick<SessionAvailabilityTimeBlockRow, 'startAt' | 'endAt'>;

type CalendarAvailabilityData = {
  blocks: CalendarAvailabilityBlock[];
};

/** Discord に作成済みのチャンネル */
type CreatedSessionChannels = {
  /** 作成に使ったテンプレートの名前。残していない時期に作ったものでは null */
  templateName: string | null;
  /** 残っているチャンネルの数。カテゴリだけが残っていれば 0 */
  channelCount: number;
  isDeleting: boolean;
  /** 直前の削除が、途中で止まったか */
  isDeletionFailed: boolean;
  /** Discord で開く、最初のテキストチャンネル。テキストチャンネルが無ければ null */
  openChannel: { guildId: string; channelId: string } | null;
};

/** チャンネルの作成・削除が、いまどこまで進んでいるか */
type ChannelProgress = 'none' | 'creating' | 'created' | 'deleting';

/** チャンネルの作成先の候補。unlinked なら、頼んだ人が Discord を連携していない */
type ChannelGuilds =
  | { status: 'unlinked' }
  | ({ status: 'linked' } & Pick<GuildChoicesPage, 'guilds' | 'botInvite'>);

/** 確かめ終えた、まだチャンネルに入れない人の名前 */
type MissingMemberNames = Omit<MissingMembers, 'nextOffset'>;

/** チャンネルを作れなかった理由 */
type ChannelCreationFailure = SaveFailure & {
  /** 権限が足りなかったときに、確かめ直した足りない権限 */
  botPermissions?: BotPermissionCheck;
};

/** セッションに選ばれているチャンネル構成 */
type SessionChannelTemplate = {
  /** 既定のテンプレートの ID か、利用者が作ったテンプレートの ID */
  templateId: string;
  name: string;
  /** 作った人の名前。自分のテンプレートと既定のテンプレートでは null */
  ownerName: string | null;
  /** Discord を連携していない、確定した参加者 */
  unlinkedUserIds: string[];
  /** チャンネルを作っている途中か */
  isCreating: boolean;
  /** 作成済みのチャンネル。まだ作っていなければ null */
  created: CreatedSessionChannels | null;
};

/** Discord を連携していないため、チャンネルに入れない参加者 */
type UnlinkedParticipant = Pick<User, 'userId' | 'image'> & { name: string };

/** 詳細の「Discordのチャンネル」に出すもの */
type SessionChannelTemplateView =
  | { status: 'unavailable' }
  | ({
      status: 'created';
      unlinkedParticipants: UnlinkedParticipant[];
    } & CreatedSessionChannels)
  | { status: 'creating'; templateName: string }
  | {
      status: 'selectable';
      templateId: string;
      ownTemplates: OwnChannelTemplate[];
      /** ほかの主催者のテンプレートが選ばれているときだけ持つ */
      othersTemplate: OthersChannelTemplate | undefined;
      unlinkedParticipants: UnlinkedParticipant[];
    };

export type {
  GameSession,
  GameScheduleTimeBlock,
  Scenario,
  ScenarioSystem,
  SessionParticipant,
  User,
  SessionLink,
  ParticipantWithUser,
  TimelineEvent,
  SessionDetail,
  SessionDetailView,
  CreatedSessionChannels,
  ChannelProgress,
  ChannelCreationFailure,
  ChannelGuilds,
  MissingMemberNames,
  SessionChannelTemplate,
  SessionChannelTemplateView,
  UnlinkedParticipant,
  SessionParticipantView,
  MySessionWithRole,
  HistorySession,
  HistoryEntry,
  HistoryOverview,
  HistoryOverviewSessionDetails,
  NextUpcomingSession,
  UpcomingSession,
  SessionCompactRowSession,
  UpcomingSessionPage,
  PublicSession,
  ViewType,
  PublicSortOption,
  UpcomingSortOption,
  HistorySortOption,
  RoleFilterValue,
  StatusFilterValue,
  SessionPhase,
  PublicSearchParams,
  SearchResult,
  PublicSearchResult,
  CalendarSession,
  CalendarData,
  CalendarAvailabilityBlock,
  CalendarAvailabilityData,
};

/** ユーザーのセッションにおける役割 */
export type UserRole = 'manager' | 'participant' | 'guest';
