import type { Database } from '@/db/types';

type ConfirmedMember = {
  userId: string;
  participantType: Database['public']['Enums']['participant_type'];
};

/**
 * 進行役（PC 番号を選べて、すべてのチャンネルを見られる人）を選ぶ。
 * 主催者のうち、GM がいるのにプレイヤーか観戦者として参加している作成者を除く。
 * DB の is_session_master と同じ規則
 */
export const resolveSessionMasterIds = (
  managerIds: string[],
  creatorId: string,
  confirmedMembers: ConfirmedMember[],
): string[] => {
  const isPlayingCreator =
    managerIds.length > 1 &&
    confirmedMembers.some(
      ({ userId, participantType }) =>
        userId === creatorId && participantType !== 'KEEPER',
    );
  return isPlayingCreator
    ? managerIds.filter((userId) => userId !== creatorId)
    : managerIds;
};
