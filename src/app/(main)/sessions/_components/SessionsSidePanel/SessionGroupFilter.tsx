'use client';

import { isNil } from 'ramda';

import { UPCOMING_GROUP_LABELS, UPCOMING_GROUPS } from '../../upcomingGroups';

import { RadioGroup } from '@/components/elements/radio-group';

type SessionGroup = (typeof UPCOMING_GROUPS)[number];

type SessionGroupFilterProps = {
  counts?: Record<SessionGroup, number | undefined>;
  group: SessionGroup;
  onGroupChange: (group: SessionGroup) => void;
};

/** セッショングループの選択肢と件数を表示する。 */
export const SessionGroupFilter = ({
  counts,
  group,
  onGroupChange,
}: SessionGroupFilterProps) => {
  return (
    <RadioGroup
      variant="list"
      orientation="vertical"
      aria-label="表示の切り替え"
      name="session-group"
      items={UPCOMING_GROUPS.map((value) => {
        const label = UPCOMING_GROUP_LABELS[value];
        const count = counts?.[value];
        return isNil(count)
          ? { value, label }
          : { value, label, count: { value: count, unit: '件' } };
      })}
      value={group}
      onValueChange={({ value }) => {
        const next = UPCOMING_GROUPS.find((option) => option === value);
        if (!isNil(next)) onGroupChange(next);
      }}
    />
  );
};

export type { SessionGroupFilterProps };
