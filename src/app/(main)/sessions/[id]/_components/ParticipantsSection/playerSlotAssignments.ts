import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';

import type { SessionParticipantView } from '../../../interface';
import type { PlayerSlotAssignment } from '../../schema';

export const participantName = ({
  user,
}: Pick<SessionParticipantView, 'user'>): string =>
  user.nickname || user.userName;

/** PC 番号を持てる人（確定したプレイヤー） */
export const listSlotHolders = (participants: SessionParticipantView[]) =>
  participants.filter(
    ({ participantType, participantStatus }) =>
      participantType === ParticipantTypes.PLAYER.value &&
      participantStatus === ParticipantStatuses.CONFIRMED.value,
  );

/** 保存されている番号のうち、画面に出ているプレイヤーのもの */
export const listSavedAssignments = (
  participants: SessionParticipantView[],
): PlayerSlotAssignment[] =>
  listSlotHolders(participants).flatMap(({ userId, playerSlot }) =>
    playerSlot === null ? [] : [{ userId, slot: playerSlot }],
  );

const findSlot = (
  assignments: PlayerSlotAssignment[],
  userId: string,
): number | null =>
  assignments.find((assignment) => assignment.userId === userId)?.slot ?? null;

/** 1人の番号を選び直した結果。null は未割り当て */
export const assignSlot = (
  assignments: PlayerSlotAssignment[],
  userId: string,
  slot: number | null,
): PlayerSlotAssignment[] => {
  const others = assignments.filter(
    (assignment) => assignment.userId !== userId,
  );
  return slot === null ? others : [...others, { userId, slot }];
};

export const hasOverlap = (assignments: PlayerSlotAssignment[]): boolean =>
  new Set(assignments.map(({ slot }) => slot)).size < assignments.length;

/** 1人の番号と、ほかの人が担当している番号、番号が重なっている人の名前 */
export const describeSlot = (
  holders: SessionParticipantView[],
  assignments: PlayerSlotAssignment[],
  userId: string,
) => {
  const slot = findSlot(assignments, userId);
  const owners = holders.flatMap((holder) => {
    const ownerSlot = findSlot(assignments, holder.userId);
    return holder.userId === userId || ownerSlot === null
      ? []
      : [{ slot: ownerSlot, name: participantName(holder) }];
  });
  return {
    slot,
    owners,
    overlappingNames: owners
      .filter((owner) => owner.slot === slot)
      .map(({ name }) => name),
  };
};
