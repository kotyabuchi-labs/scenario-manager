'use client';

import * as styles from '../../styles';

import { Select } from '@/components/elements/select/select';

type PlayerSlotSelectProps = {
  playerName: string;
  slot: number | null;
  /** 選べる番号の上限 */
  slotCount: number;
  /** ほかのプレイヤーが担当している番号と、その人の名前 */
  owners: { slot: number; name: string }[];
  isOverlapping: boolean;
  /** 番号の説明と、重なりのエラーの ID */
  describedBy: string;
  onSelect: (slot: number | null) => void;
};

const UNASSIGNED = 'unassigned';

/** プレイヤーが担当する PC 番号を選ぶ欄（進行役向け）。 */
export const PlayerSlotSelect = ({
  playerName,
  slot,
  slotCount,
  owners,
  isOverlapping,
  describedBy,
  onSelect,
}: PlayerSlotSelectProps) => {
  const slots = Array.from({ length: slotCount }, (_, index) => index + 1);
  const items = [
    { label: '未割り当て', value: UNASSIGNED },
    ...slots.map((number) => {
      const names = owners
        .filter((owner) => owner.slot === number)
        .map(({ name }) => name);
      return {
        label: `PC${number}`,
        value: `${number}`,
        ...(names.length > 0 ? { note: `${names.join('・')}が担当` } : {}),
      };
    }),
  ];

  return (
    <Select
      items={items}
      value={[slot === null ? UNASSIGNED : `${slot}`]}
      onValueChange={({ value: [selected] }) =>
        onSelect(slots.find((number) => `${number}` === selected) ?? null)
      }
      size="sm"
      focusStyle="field"
      invalid={isOverlapping}
      className={styles.participants_slotSelect}
      positioning={{ placement: 'bottom-end', sameWidth: false }}
      aria-label={`${playerName}さんが担当するPC`}
      aria-describedby={describedBy}
    />
  );
};

export type { PlayerSlotSelectProps };
