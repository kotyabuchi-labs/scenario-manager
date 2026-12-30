'use client';

import { useEffect, useState } from 'react';
import { Accessibility } from '@dnd-kit/dom';
import { DragDropProvider, PointerSensor } from '@dnd-kit/react';
import { isSortable } from '@dnd-kit/react/sortable';
import { CaretDown, Plus } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { ChannelRow } from './ChannelRow';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import {
  countCreatedChannels,
  MAX_CREATED_CHANNELS,
} from '@/lib/channelTemplates/schema';
import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

import type { ComponentProps, RefObject } from 'react';
import type { TemplateIssues } from './templateIssues';
import type { TemplateChannels } from './useTemplateChannels';

type ChannelListProps = Pick<
  TemplateChannels,
  | 'ids'
  | 'channels'
  | 'selectedIndex'
  | 'announcement'
  | 'addChannel'
  | 'removeChannel'
  | 'moveChannel'
> & {
  issues: TemplateIssues;
  /** 選んだチャンネルの設定を、並びに重ねて開いているか */
  isSettingsOpen: boolean;
  listRef: RefObject<HTMLElement | null>;
  /** 選んだチャンネルの行のボタン */
  selectedRef: RefObject<HTMLButtonElement | null>;
  onSelect: (index: number) => void;
};

/** 作るチャンネルの並び。ドラッグで並べ替え、最後にチャンネルを足す。 */
export const ChannelList = ({
  ids,
  channels,
  selectedIndex,
  announcement,
  addChannel,
  removeChannel,
  moveChannel,
  issues,
  isSettingsOpen,
  listRef,
  selectedRef,
  onSelect,
}: ChannelListProps) => {
  const [isRemoved, setIsRemoved] = useState(false);

  // 押した削除のボタンは行ごと消えるので、選ばれている行にフォーカスを移す
  useEffect(() => {
    if (!isRemoved) return;
    selectedRef.current?.focus();
    setIsRemoved(false);
  }, [isRemoved, selectedRef]);

  const handleRemove = (index: number) => {
    if (channels.length === 1) return;
    removeChannel(index);
    setIsRemoved(true);
  };

  const handleDragEnd: ComponentProps<typeof DragDropProvider>['onDragEnd'] = ({
    canceled,
    operation: { source },
  }) => {
    if (canceled || !isSortable(source)) return;
    moveChannel(source.initialIndex, source.index);
  };

  return (
    <section
      ref={listRef}
      className={styles.channels}
      data-settings-open={isSettingsOpen || undefined}
      aria-labelledby="template-channels"
    >
      <div className={styles.section_header}>
        <h3 id="template-channels" className={styles.section_title}>
          チャンネルの並び
        </h3>
      </div>
      <p className={`${styles.category} ${styles.wideOnly}`}>
        <CaretDown size={14} weight="bold" aria-hidden="true" />
        カテゴリ: [12/19,20]セッション名
        <Badge size="xs" variant="subtle">
          自動
        </Badge>
      </p>
      <DragDropProvider
        sensors={[PointerSensor]}
        // 既定の読み上げは英語で、隠したつまみにも Tab で止まるようになる。知らせは下の output で出す
        plugins={(defaults) =>
          defaults.filter((plugin) => plugin !== Accessibility)
        }
        onDragEnd={handleDragEnd}
      >
        <ol
          className={styles.rows}
          aria-label="作るチャンネル（上から順に作る）"
        >
          {ids.map((id, index) => {
            const channel = channels[index];
            if (isNil(channel)) return null;
            return (
              <ChannelRow
                key={id}
                id={id}
                selectRef={index === selectedIndex ? selectedRef : undefined}
                index={index}
                channel={channel}
                isSelected={index === selectedIndex}
                isEditing={isSettingsOpen && index === selectedIndex}
                hasIssue={
                  !isNil(
                    issues.channels[index]?.name ??
                      issues.channels[index]?.slots,
                  )
                }
                isRemovable={channels.length > 1}
                onSelect={() => onSelect(index)}
                onRemove={() => handleRemove(index)}
              />
            );
          })}
        </ol>
      </DragDropProvider>
      <output className={styles.srOnly}>{announcement}</output>
      <div className={styles.addRow}>
        <Button
          type="button"
          size="sm"
          className={styles.touchButton}
          variant="subtle"
          status="secondary"
          prefix={<Plus aria-hidden="true" />}
          aria-label="テキストチャンネルを足す"
          onClick={() => addChannel('text')}
        >
          <span>
            テキスト<span className={styles.wideOnly}>チャンネル</span>を足す
          </span>
        </Button>
        <Button
          type="button"
          size="sm"
          className={styles.touchButton}
          variant="subtle"
          status="secondary"
          prefix={<Plus aria-hidden="true" />}
          aria-label="ボイスチャンネルを足す"
          onClick={() => addChannel('voice')}
        >
          <span>
            ボイス<span className={styles.wideOnly}>チャンネル</span>を足す
          </span>
        </Button>
        <p
          className={styles.count}
          data-invalid={issues.isTooMany || undefined}
        >
          PLが{MAX_PLAYER_SLOTS}人のとき{' '}
          {countCreatedChannels(channels, MAX_PLAYER_SLOTS)} /{' '}
          {MAX_CREATED_CHANNELS} チャンネル
        </p>
      </div>
    </section>
  );
};

export type { ChannelListProps };
