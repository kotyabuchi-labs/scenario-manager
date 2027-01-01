import { useId } from 'react';

import { AccessIcon } from './AccessIcon';
import { ChannelTargetField } from './ChannelTargetField';
import { ACCESS_NAMES, isKeeperOnly, KEEPER_ONLY } from './channelLabels';
import * as styles from './styles';

import { Pill } from '@/components/elements/Pill';
import { RadioGroup } from '@/components/elements/radio-group';
import { channelAccessSchema } from '@/lib/channelTemplates/schema';

import type {
  ChannelAccess,
  TemplateChannel,
} from '@/lib/channelTemplates/schema';

const ACCESS_ITEMS = channelAccessSchema.options.map((access) => ({
  value: access,
  label: ACCESS_NAMES[access],
  leadingVisual: <AccessIcon access={access} />,
}));

type AccessSettings = Pick<
  TemplateChannel,
  'isPerPlayer' | 'playerAccess' | 'spectatorAccess' | 'target' | 'slots'
>;

const toAccess = (value: string | null): ChannelAccess =>
  value === 'write' || value === 'read' ? value : 'hidden';

type ChannelAccessFieldProps = {
  channel: AccessSettings;
  slotsError: string | undefined;
  /** 指で押しやすい高さにするか */
  isSheet: boolean;
  onChange: (patch: Partial<Omit<AccessSettings, 'isPerPlayer'>>) => void;
};

/** PL と観戦者ができることを、それぞれの行で選ぶ。 */
export const ChannelAccessField = ({
  channel: { isPerPlayer, playerAccess, spectatorAccess, target, slots },
  slotsError,
  isSheet,
  onChange,
}: ChannelAccessFieldProps) => {
  const labelId = useId();
  const size = isSheet ? 'md' : 'sm';
  const playerLabel = isPerPlayer ? '担当のPL' : 'PL';

  return (
    // biome-ignore lint/a11y/useSemanticElements: 見出しの横に札を並べるので、legend にできない
    <div
      role="group"
      aria-labelledby={labelId}
      className={styles.settings_group}
    >
      <div className={styles.access_header}>
        <span id={labelId} className={styles.settings_label}>
          権限
        </span>
        {isKeeperOnly({ playerAccess, spectatorAccess }) ? (
          <Pill tone="neutralSubtle" size="xs">
            {KEEPER_ONLY}
          </Pill>
        ) : null}
      </div>
      <div className={styles.access_row}>
        <span aria-hidden="true">{playerLabel}</span>
        <RadioGroup
          variant="segment"
          itemWidth="equal"
          size={size}
          aria-label={`${playerLabel}の権限`}
          items={ACCESS_ITEMS}
          value={playerAccess}
          onValueChange={({ value }) =>
            onChange({ playerAccess: toAccess(value) })
          }
        />
        {isPerPlayer || playerAccess === 'hidden' ? null : (
          <ChannelTargetField
            target={target}
            slots={slots}
            error={slotsError}
            isSheet={isSheet}
            onChange={(patch) => onChange(patch)}
          />
        )}
      </div>
      <div className={styles.access_row}>
        <span aria-hidden="true">観戦者</span>
        <RadioGroup
          variant="segment"
          itemWidth="equal"
          size={size}
          aria-label="観戦者の権限"
          items={ACCESS_ITEMS}
          value={spectatorAccess}
          onValueChange={({ value }) =>
            onChange({ spectatorAccess: toAccess(value) })
          }
        />
      </div>
      <p className={styles.hint}>
        サーバーの管理者には、すべてのチャンネルが表示されます。
      </p>
    </div>
  );
};

export type { ChannelAccessFieldProps };
