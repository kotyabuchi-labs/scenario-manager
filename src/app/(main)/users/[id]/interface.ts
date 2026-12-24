import type { ParticipantTypes } from '@/db/enum';
import type {
  GameSessionRow,
  PublicUserRow,
  ScenarioRow,
  ScenarioSystemRow,
  UserReviewRow,
} from '@/db/helpers';
import type { ReviewRole } from '@/lib/reviewRole';

// ユーザー型
type User = PublicUserRow;

type PlayRole =
  (typeof ParticipantTypes)[keyof typeof ParticipantTypes]['shortLabel'];

type PlayRecord = Pick<
  GameSessionRow,
  'gameSessionId' | 'sessionName' | 'sessionPhase'
> & {
  scenario:
    | (Pick<ScenarioRow, 'scenarioId' | 'name'> & {
        systemName: ScenarioSystemRow['name'] | null;
      })
    | null;
  startsAt: string | null;
  durationMinutes: number | null;
  role: PlayRole;
  participants: PlayParticipant[];
};

/** 完了したセッション1件のうち、回数を数えるのに使う分 */
type CompletedPlay = Pick<PlayRecord, 'role'> & {
  systemName: ScenarioSystemRow['name'] | null;
};

type PlayParticipant = Pick<User, 'userId' | 'image'> & {
  nickname: User['nickname'] | null;
};

type UserReview = UserReviewRow & {
  scenario: Pick<ScenarioRow, 'scenarioId' | 'name'> | null;
  session:
    | (Pick<GameSessionRow, 'keeperId'> & { startsAt: string | null })
    | null;
  role: ReviewRole;
};

// ページProps
type UserProfilePageProps = {
  params: Promise<{
    id: string;
  }>;
};

export type {
  CompletedPlay,
  PlayRecord,
  User,
  UserProfilePageProps,
  UserReview,
};
