import { Hash } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';

import type { PropsWithChildren } from 'react';

type ChannelTemplateCardProps = PropsWithChildren<{
  /** 構成の要約か、使ったテンプレートの名前 */
  summary: string | null;
  /** 作成済みなどの状態 */
  state?: string;
}>;

/** チャンネル構成のカード。右側に、選ぶ欄か操作のボタンを置く */
export const ChannelTemplateCard = ({
  summary,
  state,
  children,
}: ChannelTemplateCardProps) => (
  <div className={styles.templateCard}>
    <span className={styles.templateCard_icon}>
      <Hash size={22} aria-hidden="true" />
    </span>
    <div className={styles.templateCard_text}>
      <div className={styles.templateCard_heading}>
        <span className={styles.templateCard_label}>チャンネル構成</span>
        {!isNil(state) && (
          <Badge size="xs" variant="muted">
            {state}
          </Badge>
        )}
      </div>
      {!isNil(summary) && (
        <span className={styles.templateCard_summary}>{summary}</span>
      )}
    </div>
    {children}
  </div>
);
