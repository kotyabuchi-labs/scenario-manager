import { ArrowSquareOut } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import type { PropsWithChildren } from 'react';

/** 新しいタブで開くリンクの文。開き方を、見た目と読み上げの両方で伝える */
export const NewTabLabel = ({ children }: PropsWithChildren) => (
  <>
    {children}
    <span className={styles.newTabLabel_note}>（新しいタブで開く）</span>
    <ArrowSquareOut aria-hidden="true" />
  </>
);
