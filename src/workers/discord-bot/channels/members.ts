import { isNil, uniq } from 'ramda';

import type {
  ChannelParticipantRow,
  ChannelSessionRow,
  ChannelUserRow,
  MemberSets,
} from './types';

/** アプリのユーザー ID → Discord ID（未連携なら null） */
export const discordIdOf = (
  users: ChannelUserRow[],
  userId: string,
): string | null =>
  users.find((u) => u.user_id === userId)?.discord_account_id ?? null;

/**
 * GM（＋作成者）・PL・観戦者を Discord ID に変換する。Discord 未連携の人は除く。
 * members は参加確定順で渡す（PC 番号の割り当て順になる）
 */
export const resolveMemberSets = (
  session: Pick<ChannelSessionRow, 'keeper_id' | 'created_by_id'>,
  members: Pick<ChannelParticipantRow, 'user_id' | 'participant_type'>[],
  users: ChannelUserRow[],
): MemberSets => {
  const toDiscordIds = (userIds: string[]) =>
    uniq(
      userIds.flatMap((id) => {
        const discordId = discordIdOf(users, id);
        return isNil(discordId) ? [] : [discordId];
      }),
    );
  const idsOfType = (type: ChannelParticipantRow['participant_type']) =>
    members.filter((m) => m.participant_type === type).map((m) => m.user_id);
  return {
    keepers: toDiscordIds([
      ...(isNil(session.keeper_id) ? [] : [session.keeper_id]),
      session.created_by_id,
      ...idsOfType('KEEPER'),
    ]),
    players: toDiscordIds(idsOfType('PLAYER')),
    spectators: toDiscordIds(idsOfType('SPECTATOR')),
  };
};
