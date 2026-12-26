import type {
  GameScheduleTimeBlockRow,
  SessionAvailabilityTimeBlockRow,
  UserRow,
} from '@/db/helpers';
import type { Database } from '@/db/types';

export type ParticipantType = Database['public']['Enums']['participant_type'];

export type AvailabilityTimeBlockRow = SessionAvailabilityTimeBlockRow;
export type ConfirmedScheduleTimeBlockRow = GameScheduleTimeBlockRow;

export type AvailabilityTimeBlockWithUser = AvailabilityTimeBlockRow &
  Pick<ScheduleMember, 'userName' | 'participantType' | 'isHost'>;

export type AvailabilityWorkspaceData = {
  sessionId: string;
  sessionName: string;
  minPlaytimeMinutes: number | null;
  /** 一度確定した日程を取り消して、調整し直しているか */
  isRescheduling: boolean;
  currentUserId: string;
  members: ScheduleMember[];
  myAvailabilityTimeBlocks: AvailabilityTimeBlockRow[];
  myLastSubmittedAt: AvailabilityTimeBlockRow['updatedAt'] | null;
  otherUserAvailabilityTimeBlocks: AvailabilityTimeBlockWithUser[];
  withdrawnMembers: WithdrawnMember[];
  confirmedScheduleTimeBlocks: ConfirmedScheduleTimeBlockRow[];
};

export type AvailabilityTimeBlockInput = {
  startAt: string;
  endAt: string;
};

export type RecommendationGroupType = 'all_users' | 'required_users_only';
export type RecommendationKind = 'single' | 'combo';

export type CoverageSummary = {
  totalRequiredUsers: number;
  totalSpectators: number;
  coveredRequiredUsers: number;
  coveredSpectators: number;
};

export type RecommendationTimeBlock = {
  startAt: string;
  endAt: string;
};

export type RecommendationItem = {
  recommendationId: string;
  kind: RecommendationKind;
  group: RecommendationGroupType;
  timeBlocks: RecommendationTimeBlock[];
  totalMinutes: number;
  meetsMinPlaytime: boolean;
  coverage: CoverageSummary;
  reasonLabels: string[];
  rankingScore: {
    priorityBucket: number;
    durationMinutes: number;
    compactnessScore: number;
  };
};

export type RecommendationGroup = {
  group: RecommendationGroupType;
  title: string;
  note?: string;
  items: RecommendationItem[];
};

export type RecommendationParticipant = {
  userId: UserRow['userId'];
  participantType: ParticipantType;
  isHost: boolean;
};

type ScheduleMember = RecommendationParticipant &
  Pick<UserRow, 'userName'> & {
    image?: UserRow['image'];
    isCurrentUser: boolean;
    hasSubmitted: boolean;
    isRequired: boolean;
  };

/** スケジュールを提出したあとに辞退した人。集計とおすすめ候補には使わず、表示だけに使う */
type WithdrawnMember = Pick<UserRow, 'userId' | 'userName' | 'image'> & {
  timeBlocks: AvailabilityTimeBlockRow[];
};

export type RecommendationSourceTimeBlock = Pick<
  AvailabilityTimeBlockRow,
  'userId' | 'startAt' | 'endAt'
>;

export type { ScheduleMember, WithdrawnMember };
