'use client';

import { useSortable } from '@dnd-kit/react/sortable';
import {
  CaretRight,
  DotsSixVertical,
  Repeat,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react/ssr';

import { ChannelKindIcon } from './ChannelKindIcon';
import { formatChannelName, listAccessLabels } from './channelLabels';
import * as styles from './styles';

import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Pill } from '@/components/elements/Pill';

import type { Ref } from 'react';
import type { TemplateChannel } from '@/lib/channelTemplates/schema';

type ChannelRowProps = {
  id: string;
  /** 行を選ぶボタン */
  selectRef?: Ref<HTMLButtonElement> | undefined;
  index: number;
  channel: TemplateChannel;
  isSelected: boolean;
  /** 設定を重ねて開いているか */
  isEditing: boolean;
  hasIssue: boolean;
  /** 最後の1つは消せない */
  isRemovable: boolean;
  onSelect: () => void;
  onRemove: () => void;
};

/** 並びの1行。押すと設定を開き、つまみのドラッグで動かす。 */
export const ChannelRow = ({
  id,
  selectRef,
  index,
  channel,
  isSelected,
  isEditing,
  hasIssue,
  isRemovable,
  onSelect,
  onRemove,
}: ChannelRowProps) => {
  const { ref, handleRef, isDragging } = useSortable({ id, index });
  const name = formatChannelName(channel);

  return (
    <li
      ref={ref}
      className={styles.row}
      data-editing={isEditing || undefined}
      data-dragging={isDragging || undefined}
    >
      {/* キーボードでは設定の「上へ」「下へ」で動かすので、つまみは指とマウスだけのものにする */}
      <span ref={handleRef} className={styles.row_handle} aria-hidden="true">
        <DotsSixVertical weight="bold" size={18} />
      </span>
      <button
        ref={selectRef}
        type="button"
        className={styles.row_select}
        aria-pressed={isSelected}
        onClick={onSelect}
      >
        <span className={styles.row_name}>
          <ChannelKindIcon kind={channel.kind} />
          <span className={styles.row_nameText} data-user-value>
            {name}
          </span>
        </span>
        <span className={styles.row_labels}>
          {channel.audience === 'per_player' ? (
            <Pill
              tone="muted"
              size="xs"
              icon={<Repeat size={12} aria-hidden="true" />}
            >
              PLの数だけ
            </Pill>
          ) : null}
          <span className={styles.row_access}>
            {listAccessLabels(channel).map((label) => (
              <Pill key={label} tone="neutralSubtle" size="xs">
                {label}
              </Pill>
            ))}
          </span>
          {hasIssue ? (
            <span className={styles.row_issue}>
              <WarningCircle size={14} aria-hidden="true" />
              要修正
            </span>
          ) : null}
        </span>
        <CaretRight size={16} className={styles.row_open} aria-hidden="true" />
      </button>
      <IconButton
        type="button"
        size="sm"
        className={styles.row_remove}
        variant="ghost"
        status="secondary"
        aria-label={`${name}を削除`}
        aria-disabled={!isRemovable}
        onClick={onRemove}
      >
        <Trash aria-hidden="true" />
      </IconButton>
    </li>
  );
};

export type { ChannelRowProps };
