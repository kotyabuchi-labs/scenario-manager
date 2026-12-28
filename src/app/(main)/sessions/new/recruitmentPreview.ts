import { isValid, min } from 'date-fns';
import { isNil } from 'ramda';

import { SESSION_VISIBILITY_NOTES } from '@/components/blocks/SessionVisibilityField';
import {
  ParticipantTypes,
  SessionPhases,
  SessionVisibilities,
} from '@/db/enum';
import { parseJstInput } from '@/lib/dateTime';
import { getTokyoDate } from '@/lib/sessionSchedule';

import type { RecruitmentCardSession } from '@/lib/recruitmentCard';
import type { UserSummary } from '../memberSearch/actions';
import type { ScenarioSummary } from './interface';
import type { SessionFormInput } from './schema';

type RecruitmentPreviewFields = Pick<
  SessionFormInput,
  | 'sessionName'
  | 'sessionDescription'
  | 'scheduleType'
  | 'scheduledAt'
  | 'scheduleCandidates'
  | 'recruitedPlayerCount'
  | 'isBeginnerFriendly'
  | 'creatorParticipantType'
  | 'invitedMembers'
  | 'visibility'
>;

/** 作成時の確定参加者と追加募集枠から、募集カードの表示に必要な値を作る。 */
export const toRecruitmentPreview = (
  values: RecruitmentPreviewFields,
  scenario: ScenarioSummary | null,
  creatorName: string,
  currentUserId?: string,
  memberUsers: UserSummary[] = [],
): RecruitmentCardSession => {
  // 自分を招待した場合は、作成者の参加種別を優先する。
  const participants = new Map(
    values.invitedMembers?.map(({ userId, participantType }) => [
      userId,
      participantType,
    ]),
  );
  participants.delete(currentUserId ?? '');
  const invitedParticipantTypes = [...participants.values()];
  const confirmedCount =
    invitedParticipantTypes.filter(
      (type) => type !== ParticipantTypes.SPECTATOR.value,
    ).length +
    (values.creatorParticipantType === ParticipantTypes.SPECTATOR.value
      ? 0
      : 1);
  const isCreatorKeeper =
    values.creatorParticipantType === ParticipantTypes.KEEPER.value;
  // 作成の処理と同じく、招待の並びで最初の GM をセッションの GM とみなす。
  const [invitedKeeperId] =
    [...participants].find(
      ([, type]) => type === ParticipantTypes.KEEPER.value,
    ) ?? [];
  const invitedKeeper = memberUsers.find(
    ({ user_id }) => user_id === invitedKeeperId,
  );
  const seats = Math.max(0, values.recruitedPlayerCount || 0);
  const capacity = confirmedCount + seats;

  // 入力の途中で日時として読めない候補は、日程に数えない。
  const candidateStarts = (values.scheduleCandidates ?? [])
    .map(({ from }) => parseJstInput(from))
    .filter(isValid);
  const startsAt =
    candidateStarts.length > 0
      ? min(candidateStarts)
      : parseJstInput(values.scheduledAt ?? '');

  return {
    sessionName: values.sessionName.trim() || 'セッション名未入力',
    sessionDescription: values.sessionDescription,
    scenarioName: scenario?.name ?? '',
    systemName: scenario?.systemName ?? '',
    systemColor: scenario?.systemColor ?? null,
    organizerName:
      isCreatorKeeper || isNil(invitedKeeper)
        ? creatorName
        : invitedKeeper.nickname,
    isKeeperUndecided: !isCreatorKeeper && isNil(invitedKeeperId),
    sessionPhase: SessionPhases.RECRUITING.value,
    scheduleDate:
      values.scheduleType === 'specify' && isValid(startsAt)
        ? getTokyoDate(startsAt)
        : null,
    maxPlayer: capacity || null,
    remainingSeatCount: capacity ? seats : null,
    minPlaytime: scenario?.minPlaytime ?? null,
    maxPlaytime: scenario?.maxPlaytime ?? null,
    isBeginnerFriendly: values.isBeginnerFriendly ?? false,
    visibility: values.visibility ?? SessionVisibilities.PUBLIC.value,
  };
};

/**
 * 見え方の下に添える説明。募集一覧に出る公開範囲でシナリオが未定なら、出る条件も伝える。
 */
export const getRecruitmentPreviewNote = (
  visibility: SessionFormInput['visibility'],
  hasScenario: boolean,
): string => {
  const note =
    SESSION_VISIBILITY_NOTES[visibility ?? SessionVisibilities.PUBLIC.value];
  if (visibility === SessionVisibilities.LINK_ONLY.value) {
    return `${note}作成後に、招待かURLでメンバーを誘えます。`;
  }
  if (hasScenario) return note;
  const listed = 'シナリオを設定すると募集一覧に表示されます。';
  return visibility === SessionVisibilities.FOLLOWERS_ONLY.value
    ? `${note}${listed}`
    : listed;
};
