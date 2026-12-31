import { Hash } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import type { PropsWithChildren } from 'react';

type ChannelTemplateCardProps = PropsWithChildren<{
  /** 構成の要約か、使ったテンプレートの名前 */
  summary: string | null;
}>;

/** チャンネル構成のカード。右側に、選ぶ欄か状態の札を置く */
export const ChannelTemplateCard = ({
  summary,
  children,
}: ChannelTemplateCardProps) => (
  <div className={styles.templateCard}>
    <span className={styles.templateCard_icon}>
      <Hash size={22} aria-hidden="true" />
    </span>
    <div className={styles.templateCard_text}>
      <span className={styles.templateCard_label}>チャンネル構成</span>
      {!isNil(summary) && (
        <span className={styles.templateCard_summary}>{summary}</span>
      )}
    </div>
    {children}
  </div>
);
