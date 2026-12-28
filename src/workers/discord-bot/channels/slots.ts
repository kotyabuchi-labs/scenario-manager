import { isNil } from 'ramda';

import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

/** PC 番号の担当（PC1 が先頭）。担当がいない番号は null */
export type Slots = (string | null)[];

type SlotPlayer = {
  userId: string;
  /** 進行役が割り当てた番号。未割り当てなら null */
  slot: number | null;
};

/**
 * セッションの PC 番号の担当を決める。players は参加が確定した順に渡す。
 * 割り当てた人を優先し、未割り当ての人は、前の番号が空いていればそのまま、
 * 無ければ参加が確定した順に空いている番号へ入れる
 */
export const assignSlots = (
  players: SlotPlayer[],
  previous: Slots,
  slotCount: number,
): Slots => {
  const slots: Slots = Array.from(
    { length: MAX_PLAYER_SLOTS },
    (_, index) =>
      players.find(({ slot }) => slot === index + 1)?.userId ?? null,
  );
  const newcomers: string[] = [];
  for (const { userId, slot } of players) {
    if (!isNil(slot)) continue;
    const kept = previous.indexOf(userId);
    if (kept >= 0 && isNil(slots[kept])) slots[kept] = userId;
    else newcomers.push(userId);
  }
  return slots.map((userId, index) =>
    isNil(userId) && index < slotCount ? (newcomers.shift() ?? null) : userId,
  );
};
