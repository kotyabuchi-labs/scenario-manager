'use client';

import { useId } from 'react';
import { CaretDown, CaretUp } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { ChannelAccessField } from './ChannelAccessField';
import { ChannelKindIcon } from './ChannelKindIcon';
import { PLAYER_SLOTS, toDiscordName } from './channelLabels';
import * as styles from './styles';

import { LabeledSwitch } from '@/components/blocks/LabeledSwitch';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { RadioGroup } from '@/components/elements/radio-group';
import { ToggleGroup } from '@/components/elements/toggle-group';
import { CHANNEL_NAME_MAX_LENGTH } from '@/lib/channelTemplates/schema';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';
import type { ChannelAccess } from './ChannelAccessField';
import type { ChannelIssues } from './templateIssues';

/** 並びの横に出す欄か、狭い幅で開くシートか */
type SettingsLayout = 'column' | 'sheet';

const KIND_ITEMS = [
  { value: 'text', label: 'テキスト' },
  { value: 'voice', label: 'ボイス' },
] as const satisfies { value: TemplateChannel['kind']; label: string }[];

const TARGET_ITEMS = [
  { value: 'players', label: 'PL全員' },
  { value: 'slots', label: '特定のPC' },
];

const SLOT_ITEMS = PLAYER_SLOTS.map((slot) => ({
  slot,
  value: `${slot}`,
  item: `PC${slot}`,
  label: `PC${slot}`,
}));

type ChannelSettingsProps = {
  channel: TemplateChannel;
  issues: ChannelIssues;
  /** 並びの中の位置（0から） */
  index: number;
  count: number;
  onChange: (patch: Partial<TemplateChannel>) => void;
  onMove: (from: number, to: number) => void;
  /** @default 'column' */
  layout?: SettingsLayout;
};

/** 並びで選んだチャンネルの、名前・種類・権限・対象の PL・位置を変える。 */
export const ChannelSettings = ({
  channel,
  issues,
  index,
  count,
  onChange,
  onMove,
  layout = 'column',
}: ChannelSettingsProps) => {
  const id = useId();
  const nameHintId = `${id}-name-hint`;
  const nameErrorId = `${id}-name-error`;
  const slotsErrorId = `${id}-slots-error`;
  const isSheet = layout === 'sheet';
  const isPerPlayer = channel.audience === 'per_player';
  const isFirst = index === 0;
  const isLast = index === count - 1;
  const access: ChannelAccess =
    channel.audience === 'members'
      ? 'everyone'
      : channel.readOnly
        ? 'read'
        : 'write';

  const discordName = toDiscordName(
    channel.kind,
    isPerPlayer ? `${channel.name}1` : channel.name,
  );
  const hasName = channel.name.trim() !== '';

  const changeAccess = (value: ChannelAccess) => {
    if (value === 'everyone') {
      onChange({ audience: 'members', readOnly: false, slots: [] });
      return;
    }
    const readOnly = value === 'read';
    onChange(
      channel.audience === 'members'
        ? { audience: 'players', readOnly }
        : { readOnly },
    );
  };

  const changeTarget = (value: string | null) =>
    onChange({ audience: value === 'slots' ? 'slots' : 'players', slots: [] });

  const changePerPlayer = (checked: boolean) =>
    onChange({ audience: checked ? 'per_player' : 'players', slots: [] });

  const changeSlots = (values: string[]) =>
    onChange({
      slots: SLOT_ITEMS.filter(({ value }) => values.includes(value)).map(
        ({ slot }) => slot,
      ),
    });

  return (
    <div className={styles.settings({ layout })}>
      <FormField
        id={`${id}-name`}
        label={isPerPlayer ? '名前（番号の前）' : '名前'}
        required
        error={issues.name ? { message: issues.name } : undefined}
        errorId={nameErrorId}
      >
        <Input
          id={`${id}-name`}
          required
          value={channel.name}
          onChange={(event) => onChange({ name: event.target.value })}
          aria-invalid={!isNil(issues.name)}
          aria-describedby={
            isNil(issues.name) ? nameHintId : `${nameErrorId} ${nameHintId}`
          }
          size="form"
          focusStyle="field"
        />
        <div id={nameHintId} className={styles.name_hint}>
          {hasName ? (
            <span className={styles.name_discord}>
              Discordでの表示
              <ChannelKindIcon kind={channel.kind} />
              <span data-user-value>{discordName}</span>
            </span>
          ) : null}
          <span
            className={styles.name_count}
            data-invalid={channel.name.length > CHANNEL_NAME_MAX_LENGTH}
          >
            {channel.name.length} / {CHANNEL_NAME_MAX_LENGTH}
          </span>
        </div>
      </FormField>

      <div className={styles.settings_group}>
        <span id={`${id}-kind`} className={styles.settings_label}>
          種類
        </span>
        <RadioGroup
          variant="option"
          aria-labelledby={`${id}-kind`}
          items={KIND_ITEMS}
          value={channel.kind}
          onValueChange={({ value }) =>
            onChange({ kind: value === 'voice' ? 'voice' : 'text' })
          }
        />
      </div>

      <LabeledSwitch
        label="PLの数だけ作る"
        description={
          hasName ? (
            <span data-user-value>
              {[1, 2, 3].map((slot) => `${channel.name}${slot}`).join('、')} …
            </span>
          ) : undefined
        }
        checked={isPerPlayer}
        onCheckedChange={({ checked }) => changePerPlayer(checked)}
      />

      {isSheet ? null : <hr className={styles.divider} />}

      <div className={styles.settings_group}>
        <span id={`${id}-access`} className={styles.settings_label}>
          権限
        </span>
        <ChannelAccessField
          labelId={`${id}-access`}
          value={access}
          canAllowEveryone={!isPerPlayer}
          onChange={changeAccess}
        />
        <p className={styles.hint}>
          サーバーの管理者には、すべてのチャンネルが表示されます。
        </p>
      </div>

      {channel.audience === 'players' || channel.audience === 'slots' ? (
        <div className={styles.settings_group}>
          <span id={`${id}-target`} className={styles.settings_label}>
            対象のPL
          </span>
          <RadioGroup
            variant="option"
            itemWidth={isSheet ? 'equal' : 'hug'}
            aria-labelledby={`${id}-target`}
            items={TARGET_ITEMS}
            value={channel.audience}
            onValueChange={({ value }) => changeTarget(value)}
          />
          {channel.audience === 'slots' ? (
            <FormField
              label="対象のPC"
              hideLegend
              error={issues.slots ? { message: issues.slots } : undefined}
              errorId={slotsErrorId}
              aria-describedby={issues.slots ? slotsErrorId : undefined}
            >
              <ToggleGroup
                multiple
                variant="option"
                size={isSheet ? 'md' : 'xs'}
                itemWidth={isSheet ? 'equal' : 'hug'}
                items={SLOT_ITEMS}
                value={channel.slots.map((slot) => `${slot}`)}
                onValueChange={({ value }) => changeSlots(value)}
              />
            </FormField>
          ) : null}
        </div>
      ) : null}

      {isSheet ? null : <hr className={styles.divider} />}

      <div className={styles.position}>
        <span className={styles.position_text}>
          並び {index + 1} / {count}
        </span>
        <Button
          type="button"
          size={isSheet ? 'md' : 'sm'}
          variant="subtle"
          status="secondary"
          prefix={<CaretUp aria-hidden="true" />}
          aria-disabled={isFirst}
          onClick={() => onMove(index, index - 1)}
        >
          上へ
        </Button>
        <Button
          type="button"
          size={isSheet ? 'md' : 'sm'}
          variant="subtle"
          status="secondary"
          prefix={<CaretDown aria-hidden="true" />}
          aria-disabled={isLast}
          onClick={() => onMove(index, index + 1)}
        >
          下へ
        </Button>
      </div>
    </div>
  );
};

export type { ChannelSettingsProps };
