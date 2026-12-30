import { RadioGroup } from '@ark-ui/react/radio-group';
import { Check, Eye, EyeSlash, PencilSimple } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import type { Icon } from '@phosphor-icons/react';

/** そのチャンネルでできること */
type Ability = 'write' | 'read' | 'hidden';

const ABILITIES = {
  write: { label: '投稿可', Icon: PencilSimple },
  read: { label: '閲覧のみ', Icon: Eye },
  hidden: { label: '非表示', Icon: EyeSlash },
} as const satisfies Record<Ability, { label: string; Icon: Icon }>;

const ROLES = ['GM', '対象のPL', '観戦者'] as const;

/** 選べる権限。abilities は ROLES と同じ順に並べる */
const ACCESS_OPTIONS = [
  {
    value: 'everyone',
    label: '全員が投稿',
    abilities: ['write', 'write', 'write'],
  },
  {
    value: 'read',
    label: '特定のPLが閲覧',
    abilities: ['write', 'read', 'hidden'],
  },
  {
    value: 'write',
    label: '特定のPLが投稿',
    abilities: ['write', 'write', 'hidden'],
  },
] as const satisfies {
  value: string;
  label: string;
  abilities: [Ability, Ability, Ability];
}[];

type ChannelAccess = (typeof ACCESS_OPTIONS)[number]['value'];

type ChannelAccessFieldProps = {
  /** 欄の名前が入った要素の ID */
  labelId: string;
  value: ChannelAccess;
  /** 全員が投稿できる権限を選べるか。PL ごとのチャンネルでは選べない */
  canAllowEveryone: boolean;
  onChange: (value: ChannelAccess) => void;
};

/** 権限を、GM・対象の PL・観戦者ができることの表から選ぶ。 */
export const ChannelAccessField = ({
  labelId,
  value,
  canAllowEveryone,
  onChange,
}: ChannelAccessFieldProps) => {
  const options = ACCESS_OPTIONS.filter(
    (option) => canAllowEveryone || option.value !== 'everyone',
  );

  return (
    <RadioGroup.Root
      value={value}
      onValueChange={(details) => {
        const next = options.find((option) => option.value === details.value);
        if (next) onChange(next.value);
      }}
      aria-labelledby={labelId}
      className={styles.access}
    >
      <div className={styles.access_header} aria-hidden="true">
        <span />
        {ROLES.map((role) => (
          <span key={role}>{role}</span>
        ))}
      </div>
      {options.map((option) => {
        const summaryId = `${labelId}-${option.value}`;
        return (
          <RadioGroup.Item
            key={option.value}
            value={option.value}
            className={styles.access_row}
          >
            <span className={styles.access_name}>
              <RadioGroup.ItemControl className={styles.access_mark}>
                <Check size={12} weight="bold" aria-hidden="true" />
              </RadioGroup.ItemControl>
              <RadioGroup.ItemText>{option.label}</RadioGroup.ItemText>
            </span>
            {option.abilities.map((ability, index) => {
              const { label, Icon: AbilityIcon } = ABILITIES[ability];
              return (
                <span
                  key={ROLES[index]}
                  className={styles.access_ability({ ability })}
                  aria-hidden="true"
                >
                  <AbilityIcon size={16} />
                  {label}
                </span>
              );
            })}
            <span id={summaryId} className={styles.srOnly}>
              {option.abilities
                .map(
                  (ability, index) =>
                    `${ROLES[index]}: ${ABILITIES[ability].label}`,
                )
                .join('、')}
            </span>
            <RadioGroup.ItemHiddenInput
              aria-label={option.label}
              aria-describedby={summaryId}
            />
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
};

export type { ChannelAccess, ChannelAccessFieldProps };
