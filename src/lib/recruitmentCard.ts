import { isNil } from 'ramda';

import { toSessionSchedule } from './sessionSchedule';

import type {
  GameScheduleTimeBlockRow,
  GameSessionRow,
  ScenarioRow,
  ScenarioSystemRow,
  UserRow,
} from '@/db/helpers';

type RecruitmentCardSession = Pick<
  GameSessionRow,
  | 'sessionName'
  | 'sessionDescription'
  | 'isBeginnerFriendly'
  | 'scheduleDate'
  | 'visibility'
> &
  Pick<ScenarioRow, 'minPlaytime' | 'maxPlaytime'> & {
    scenarioName: ScenarioRow['name'];
    systemName: ScenarioSystemRow['name'];
    systemColor: ScenarioSystemRow['color'] | null;
    /** 募集の主催として見せる人。GM、決まっていなければ作成者 */
    organizerName: UserRow['nickname'] | null;
    isKeeperUndecided: boolean;
    sessionPhase: string;
    scheduleTimeBlocks?: Pick<GameScheduleTimeBlockRow, 'startAt' | 'endAt'>[];
    maxPlayer: GameSessionRow['maxParticipantCount'] | null;
    remainingSeatCount: GameSessionRow['remainingSeatCount'] | null;
  };

/** 空き状況と、空席がある場合に添える定員を返す。 */
export const formatSeatLabel = (
  remainingSeatCount: RecruitmentCardSession['remainingSeatCount'],
  maxPlayer: RecruitmentCardSession['maxPlayer'],
) => {
  if (isNil(maxPlayer) || maxPlayer <= 0) return { status: '定員なし' };
  if (isNil(remainingSeatCount)) return { status: `定員 ${maxPlayer}人` };
  if (remainingSeatCount <= 0) return { status: '満席' };
  return {
    status: `残り${remainingSeatCount}席`,
    capacity: `/ ${maxPlayer}人`,
  };
};

/** 最初の確定ブロックを優先し、カードに表示する開催日を日本時間で返す。 */
export const getRecruitmentDate = (
  scheduleTimeBlocks: RecruitmentCardSession['scheduleTimeBlocks'],
  scheduleDate: RecruitmentCardSession['scheduleDate'],
) => {
  const [schedule] = toSessionSchedule(
    scheduleTimeBlocks?.slice(0, 1) ?? [],
    scheduleDate,
  );
  return schedule?.date ?? null;
};

export type { RecruitmentCardSession };
