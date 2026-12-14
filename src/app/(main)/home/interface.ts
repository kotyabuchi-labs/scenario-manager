import type {
  GameSessionRow,
  ScenarioSystemRow,
  SessionParticipantRow,
} from '@/db/helpers';
import type { SessionScheduleRow } from '@/lib/sessionSchedule';
import type { ScenarioCardData } from '../scenarios/interface';

export type HomeTodo = Pick<GameSessionRow, 'gameSessionId' | 'sessionName'> &
  (
    | {
        kind: 'application';
        pendingCount: number;
        isHost: boolean;
        isKeeper: boolean;
      }
    | { kind: 'availability' }
  );

export type UpcomingSession = Pick<
  GameSessionRow,
  'gameSessionId' | 'sessionName' | 'sessionPhase'
> & {
  systemName: string | null;
  systemColor: ScenarioSystemRow['color'] | null;
  isHost: boolean;
  role: SessionParticipantRow['participantType'] | null;
  schedule: SessionScheduleRow | null;
};

export type UpcomingSessionsData = {
  sessions: UpcomingSession[];
  totalCount: number;
  hasMore: boolean;
};

// アクティビティアイテム
export type ActivityItem = {
  id: string;
  type:
    | 'participant_joined'
    | 'scenario_updated'
    | 'session_completed'
    | 'review_created';
  description: string;
  actorName: string;
  targetName: string;
  timestamp: string;
};

// カレンダー用セッション日程
export type CalendarSessionDate = {
  scheduleDate: string;
  sessionId: string;
  sessionName: string;
};

// Props型
export type UpcomingSessionsProps = {
  upcoming: UpcomingSessionsData | null;
};

export type NewScenariosProps = {
  scenarios: ScenarioCardData[] | null;
};

export type ActivityTimelineProps = {
  activities: ActivityItem[] | null;
};
