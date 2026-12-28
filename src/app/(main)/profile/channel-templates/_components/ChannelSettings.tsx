'use client';

import { useId } from 'react';
import { CaretDown, CaretUp } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { PLAYER_SLOTS } from './channelLabels';
import * as styles from './styles';

import { LabeledSwitch } from '@/components/blocks/LabeledSwitch';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { RadioGroup } from '@/components/elements/radio-group';
import { ToggleGroup } from '@/components/elements/toggle-group';
import { CHANNEL_NAME_MAX_LENGTH } from '@/lib/channelTemplates/schema';
import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';
import type { ChannelIssues } from './templateIssues';

const KIND_ITEMS = [
  { value: 'text', label: 'テキスト' },
  { value: 'voice', label: 'ボイス' },
] as const satisfies { value: TemplateChannel['kind']; label: string }[];

const READ_ITEM = {
  value: 'read',
  label: '特定のPLだけ閲覧できる（投稿はできない）',
  description: 'GMが書いて対象のPLが読む（共通情報・HOなど）。ボイスは聞くだけ',
};
const WRITE_ITEM = {
  value: 'write',
  label: '特定のPLだけ閲覧・投稿できる',
  description: '対象のPLとGMだけのやりとり（PC別・密談など）',
};
const ACCESS_ITEMS = [
  {
    value: 'everyone',
    label: '全員が閲覧・投稿できる',
    description: 'GM・PL全員・観戦者。観戦者が投稿できるのはここだけ',
  },
  READ_ITEM,
  WRITE_ITEM,
];
const PER_PLAYER_ACCESS_ITEMS = [
  { ...READ_ITEM, label: '閲覧できる（投稿はできない）' },
  { ...WRITE_ITEM, label: '閲覧・投稿できる' },
];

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
};

/** 並びで選んだチャンネルの、名前・種類・権限・対象の PL・位置を変える。 */
export const ChannelSettings = ({
  channel,
  issues,
  index,
  count,
  onChange,
  onMove,
}: ChannelSettingsProps) => {
  const id = useId();
  const nameHintId = `${id}-name-hint`;
  const nameErrorId = `${id}-name-error`;
  const slotsHintId = `${id}-slots-hint`;
  const slotsErrorId = `${id}-slots-error`;
  const isPerPlayer = channel.audience === 'per_player';
  const isFirst = index === 0;
  const isLast = index === count - 1;
  const access =
    channel.audience === 'members'
      ? 'everyone'
      : channel.readOnly
        ? 'read'
        : 'write';

  const getNameHint = () => {
    if (isPerPlayer) {
      return `作るときは「${channel.name}1」「${channel.name}2」のように番号を付ける。テキストチャンネルの英字は Discord で小文字になる`;
    }
    return `テキストチャンネルの英字は Discord で小文字になり、空白は「-」になる。${CHANNEL_NAME_MAX_LENGTH}文字まで`;
  };

  const changeAccess = (value: string | null) => {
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
    <div className={styles.settings}>
      <FormField
        id={`${id}-name`}
        label={isPerPlayer ? '名前（番号の前）' : '名前'}
        required
        requiredText="必須"
        hint={getNameHint()}
        hintId={nameHintId}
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
            issues.name ? `${nameErrorId} ${nameHintId}` : nameHintId
          }
          focusStyle="field"
        />
      </FormField>

      <div className={styles.settings_group}>
        <span id={`${id}-kind`} className={styles.settings_label}>
          種類
        </span>
        <RadioGroup
          variant="segment"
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
        description={`PL 1人に1つずつ作り、番号を付ける。最大${MAX_PLAYER_SLOTS}つ。対象は番号ごとの担当のPLだけ`}
        checked={isPerPlayer}
        onCheckedChange={({ checked }) => changePerPlayer(checked)}
      />

      <div className={styles.settings_group}>
        <span id={`${id}-access`} className={styles.settings_label}>
          権限
        </span>
        <p id={`${id}-access-hint`} className={styles.hint}>
          GMはどのチャンネルでも閲覧・投稿できる。対象はセッションの参加者だけ（サーバーの管理者は
          Discord 側の権限のまま）
        </p>
        <RadioGroup
          variant="card"
          orientation="vertical"
          aria-labelledby={`${id}-access`}
          aria-describedby={`${id}-access-hint`}
          items={isPerPlayer ? PER_PLAYER_ACCESS_ITEMS : ACCESS_ITEMS}
          value={access}
          onValueChange={({ value }) => changeAccess(value)}
        />
      </div>

      {channel.audience === 'players' || channel.audience === 'slots' ? (
        <div className={styles.settings_group}>
          <span id={`${id}-target`} className={styles.settings_label}>
            対象のPL
          </span>
          <RadioGroup
            variant="segment"
            aria-labelledby={`${id}-target`}
            items={TARGET_ITEMS}
            value={channel.audience}
            onValueChange={({ value }) => changeTarget(value)}
          />
          {channel.audience === 'slots' ? (
            <FormField
              label="対象のPC"
              hideLegend
              hint="選んだ番号のPCのPLだけが対象。PLがその人数に届かない番号は無視する"
              hintId={slotsHintId}
              error={issues.slots ? { message: issues.slots } : undefined}
              errorId={slotsErrorId}
              aria-describedby={
                issues.slots ? `${slotsErrorId} ${slotsHintId}` : slotsHintId
              }
            >
              <ToggleGroup
                multiple
                variant="wrapped"
                items={SLOT_ITEMS}
                value={channel.slots.map((slot) => `${slot}`)}
                onValueChange={({ value }) => changeSlots(value)}
              />
            </FormField>
          ) : null}
        </div>
      ) : null}

      <div className={styles.position}>
        <span className={styles.position_text}>
          並び {index + 1} / {count}
        </span>
        <Button
          type="button"
          size="sm"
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
          size="sm"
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
