import type { ParticipantRole } from '@/components/blocks/ParticipantRoleBadge/labels';
import type { SessionPhases } from '@/db/enum';
import type { SessionScheduleRow } from '@/lib/sessionSchedule';
import type {
  ScenarioDetail,
  UserReview,
} from '../../../scenarios/[id]/interface';
import type { HistorySession, SessionDetail, User } from '../../interface';

type EndedPhase = Extract<
  SessionDetail['sessionPhase'],
  keyof Pick<typeof SessionPhases, 'COMPLETED' | 'CANCELLED'>
>;

type SessionScenario = NonNullable<SessionDetail['scenario']>;
type PlayedScenario = Pick<
  SessionScenario,
  'scenarioId' | 'name' | 'scenarioImageUrl' | 'minPlaytime' | 'maxPlaytime'
> &
  Pick<ScenarioDetail, 'reviewCount' | 'avgRating'> & {
    system: Pick<SessionScenario['system'], 'name' | 'color'> | null;
  };

type ConfirmedParticipant = Pick<User, 'userId' | 'image'> &
  Pick<SessionDetail['participants'][number], 'participantType'> & {
    nickname: NonNullable<User['nickname']>;
  };

type OwnScenarioReview = {
  /** まだ投稿していないときは null */
  review: UserReview | null;
  /** 読み込めなかったときは null */
  isPlayed: boolean | null;
  /** 投稿に結び付けるセッション。GM と PL のどちらでもない人（作成しただけの人・観戦した人）では undefined */
  sessionId: SessionDetail['gameSessionId'] | undefined;
};

type EndedSessionView = Pick<
  SessionDetail,
  'gameSessionId' | 'sessionName' | 'completedAt'
> & {
  sessionPhase: EndedPhase;
  schedule:
    | (Pick<SessionScheduleRow, 'date'> &
        Pick<HistorySession, 'durationMinutes'>)
    | null;
  scenario: PlayedScenario | null;
  gm: Pick<User, 'userId' | 'userName' | 'image'> & {
    displayName: User['userName'];
  };
  participants: ConfirmedParticipant[];
  viewerRole: ParticipantRole | null;
  currentUserId: User['userId'] | null;
  /** 自分のレビュー。書けない人とセッションでは null、読み込めなかったときは unavailable */
  ownReview: OwnScenarioReview | 'unavailable' | null;
};

export type { EndedSessionView, OwnScenarioReview };
