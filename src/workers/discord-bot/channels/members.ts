import { isNil, uniq } from 'ramda';

import { assignSlots } from './slots';

import { countPlayerSlots } from '@/lib/playerSlots';
import { resolveSessionMasterIds } from '@/lib/sessionMasters';

import type { SessionViewers } from './access';
import type { Slots } from './slots';
import type {
  ChannelParticipantRow,
  ChannelSessionRow,
  ChannelUserRow,
} from './types';

/** アプリのユーザー ID → Discord ID（未連携なら null） */
export const discordIdOf = (
  users: ChannelUserRow[],
  userId: string,
): string | null =>
  users.find((u) => u.user_id === userId)?.discord_account_id ?? null;

type SessionMembership = {
  /** PC 番号の担当のアプリのユーザー。Discord 未連携の人も番号を持つ */
  slots: Slots;
  playerSlotCount: number;
  /** チャンネルを見られる人。Discord 未連携の人は除く */
  viewers: SessionViewers;
};

/** セッションの参加者から、PC 番号の担当とチャンネルを見られる人を決める。members は参加確定順で渡す */
export const resolveMembership = (
  session: ChannelSessionRow,
  members: ChannelParticipantRow[],
  users: ChannelUserRow[],
  previousSlots: Slots,
): SessionMembership => {
  const membersOf = (type: ChannelParticipantRow['participant_type']) =>
    members.filter((m) => m.participant_type === type);
  const toDiscordIds = (userIds: string[], excluded: string[] = []) =>
    uniq(userIds.flatMap((id) => discordIdOf(users, id) ?? [])).filter(
      (id) => !excluded.includes(id),
    );
  const playerRows = membersOf('PLAYER');
  const playerSlotCount = countPlayerSlots({
    maxParticipantCount: session.max_participant_count,
    remainingSeatCount: session.remaining_seat_count,
    confirmedPlayerCount: playerRows.length,
  });
  const slots = assignSlots(
    playerRows.map((m) => ({
      userId: m.user_id,
      slot: m.session_player_slots?.slot ?? null,
    })),
    previousSlots,
    playerSlotCount,
  );
  const keepers = toDiscordIds(
    resolveSessionMasterIds(
      session.manager_ids,
      session.created_by_id,
      members.map((m) => ({
        userId: m.user_id,
        participantType: m.participant_type,
      })),
    ),
  );
  const players = toDiscordIds(
    playerRows.map((m) => m.user_id),
    keepers,
  );
  return {
    slots,
    playerSlotCount,
    viewers: {
      keepers,
      players,
      spectators: toDiscordIds(
        membersOf('SPECTATOR').map((m) => m.user_id),
        [...keepers, ...players],
      ),
      slots: slots.map((userId) =>
        isNil(userId) ? null : discordIdOf(users, userId),
      ),
    },
  };
};

/** 条件に合う人だけを残す（サーバーに参加していない人を除くときに使う） */
export const filterViewers = (
  viewers: SessionViewers,
  isIncluded: (discordUserId: string) => boolean,
): SessionViewers => ({
  keepers: viewers.keepers.filter(isIncluded),
  players: viewers.players.filter(isIncluded),
  spectators: viewers.spectators.filter(isIncluded),
  slots: viewers.slots.map((id) => (!isNil(id) && isIncluded(id) ? id : null)),
});

export type { SessionMembership };
