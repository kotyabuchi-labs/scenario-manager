/** PC 番号の上限。Discord の PC 別のチャンネルもこの数まで作る */
export const MAX_PLAYER_SLOTS = 8;

type PlayerSeats = {
  /** 参加できるプレイヤーの数。0 は制限なし */
  maxParticipantCount: number;
  remainingSeatCount: number | null;
  confirmedPlayerCount: number;
};

/** セッションで使う PC 番号の数。確定したプレイヤーと空いている席の合計で、制限なしなら上限まで */
export const countPlayerSlots = ({
  maxParticipantCount,
  remainingSeatCount,
  confirmedPlayerCount,
}: PlayerSeats): number =>
  maxParticipantCount === 0
    ? MAX_PLAYER_SLOTS
    : Math.min(
        confirmedPlayerCount + Math.max(remainingSeatCount ?? 0, 0),
        MAX_PLAYER_SLOTS,
      );
