'use client';

import { useState } from 'react';
import { CaretDown } from '@phosphor-icons/react/ssr';

import { AccessLabelPills } from './AccessLabelPills';
import { ChannelKindIcon } from './ChannelKindIcon';
import { listCreatedChannels } from './channelLabels';
import * as styles from './styles';

import { NumberInput } from '@/components/elements/number-input';
import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

import type { NumberInputValueChangeDetails } from '@/components/elements/number-input';
import type { TemplateChannel } from '@/lib/channelTemplates/schema';

const DEFAULT_PLAYER_COUNT = 2;

type ChannelPreviewProps = {
  channels: TemplateChannel[];
};

/** 選んだ人数の PL で、実際に作られるチャンネルの名前と、見られる人・できることの見本。 */
export const ChannelPreview = ({ channels }: ChannelPreviewProps) => {
  const [input, setInput] = useState(`${DEFAULT_PLAYER_COUNT}`);
  const [playerCount, setPlayerCount] = useState(DEFAULT_PLAYER_COUNT);

  const changePlayerCount = ({
    value,
    valueAsNumber,
  }: NumberInputValueChangeDetails) => {
    setInput(value);
    // 空や範囲の外の間は、直前の人数の見本を残す
    if (
      valueAsNumber % 1 === 0 &&
      valueAsNumber >= 1 &&
      valueAsNumber <= MAX_PLAYER_SLOTS
    ) {
      setPlayerCount(valueAsNumber);
    }
  };

  return (
    <section className={styles.preview} aria-labelledby="template-preview">
      <div className={styles.preview_header}>
        <h3 id="template-preview" className={styles.preview_title}>
          作られるチャンネルの見本
        </h3>
        <div className={styles.preview_count}>
          <span aria-hidden="true" className={styles.preview_countLabel}>
            PLの人数
          </span>
          <div className={styles.preview_countInput}>
            <NumberInput
              aria-label="PLの人数"
              focusStyle="field"
              min={1}
              max={MAX_PLAYER_SLOTS}
              value={input}
              onValueChange={changePlayerCount}
            />
          </div>
          <span aria-hidden="true">人</span>
        </div>
      </div>
      <div className={styles.preview_box}>
        <p className={`${styles.preview_category} ${styles.wideOnly}`}>
          <CaretDown size={14} weight="bold" aria-hidden="true" />
          [12/19,20]セッション名
        </p>
        <ul
          className={styles.preview_list}
          aria-label={`PLが${playerCount}人のときに作られるチャンネル`}
        >
          {listCreatedChannels(channels, playerCount).map(
            ({ name, kind, accessLabels }, index) => (
              <li
                // 同じ名前のチャンネルも作れるので、作る順で見分ける
                // biome-ignore lint/suspicious/noArrayIndexKey: 状態を持たない行で、名前は重なりうる
                key={index}
                className={styles.preview_item}
              >
                <ChannelKindIcon kind={kind} />
                <span className={styles.preview_name} data-user-value>
                  {name}
                </span>
                <span className={styles.preview_access}>
                  <AccessLabelPills labels={accessLabels} />
                </span>
              </li>
            ),
          )}
        </ul>
      </div>
    </section>
  );
};

export type { ChannelPreviewProps };
