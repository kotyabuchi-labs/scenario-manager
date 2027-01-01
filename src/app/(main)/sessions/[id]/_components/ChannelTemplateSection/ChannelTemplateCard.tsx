import { Hash } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';
import { UnlinkedParticipants } from './UnlinkedParticipants';

import type { PropsWithChildren, ReactNode } from 'react';
import type { UnlinkedParticipant } from '../../../interface';

type ChannelTemplateCardProps = PropsWithChildren<{
  /** 構成の要約か、使ったテンプレートの名前 */
  summary: string | null;
  /** 状態の札 */
  state?: ReactNode;
  unlinkedParticipants: UnlinkedParticipant[];
}>;

/** チャンネル構成のカード。右側に、選ぶ欄か操作のボタンを置く */
export const ChannelTemplateCard = ({
  summary,
  state,
  unlinkedParticipants,
  children,
}: ChannelTemplateCardProps) => (
  <div className={styles.templateCard}>
    <span className={styles.templateCard_icon}>
      <Hash size={22} aria-hidden="true" />
    </span>
    <div className={styles.templateCard_text}>
      <div className={styles.templateCard_heading}>
        <span className={styles.templateCard_label}>チャンネル構成</span>
        {state}
      </div>
      {!isNil(summary) && (
        <span className={styles.templateCard_summary}>{summary}</span>
      )}
    </div>
    {children}
    {unlinkedParticipants.length > 0 && (
      <UnlinkedParticipants participants={unlinkedParticipants} />
    )}
  </div>
);
