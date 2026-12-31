'use client';

import { useEffect, useRef } from 'react';

import { ChannelAccessPills } from './ChannelAccessPills';
import { ChannelKindIcon } from './ChannelKindIcon';
import { formatChannelName } from './channelLabels';
import * as styles from './styles';

import type { SharedChannelTemplate } from '../interface';

type SharedTemplateContentProps = {
  template: SharedChannelTemplate;
};

/** 取り込む前に確かめる、共有されたテンプレートの中身。 */
export const SharedTemplateContent = ({
  template: { name, ownerName, channels },
}: SharedTemplateContentProps) => {
  const nameRef = useRef<HTMLHeadingElement>(null);

  // 入力の欄と入れ替わって出るので、押したボタンからフォーカスを移して読み上げる
  useEffect(() => nameRef.current?.focus(), []);

  return (
    <div className={styles.dialogBody}>
      <div className={styles.shared_header}>
        <h3 ref={nameRef} tabIndex={-1} className={styles.shared_name}>
          {name}
        </h3>
        <p className={styles.hint}>{ownerName}のテンプレート</p>
      </div>
      <ul className={styles.shared_channels} aria-label="チャンネル">
        {channels.map((channel, index) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: 並びが変わらない行で、名前は重なりうる
            key={index}
            className={styles.shared_channel}
          >
            <ChannelKindIcon kind={channel.kind} />
            <span className={styles.preview_name}>
              {formatChannelName(channel)}
            </span>
            <span className={styles.shared_labels}>
              <ChannelAccessPills channel={channel} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export type { SharedTemplateContentProps };
