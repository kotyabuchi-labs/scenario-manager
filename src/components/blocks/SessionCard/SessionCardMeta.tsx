import * as styles from './styles';

import type { ReactNode } from 'react';

type SessionCardMetaProps = {
  children: ReactNode;
  icon?: ReactNode;
  screenReaderLabel?: string;
  align?: (typeof styles.sessionCard_metaItem.variantMap.align)[number];
};

/** カードの下段に、補足ラベルを添えられる項目を表示する。 */
export const SessionCardMeta = ({
  children,
  icon,
  screenReaderLabel,
  align = 'start',
}: SessionCardMetaProps) => (
  <span className={styles.sessionCard_metaItem({ align })}>
    {icon ? (
      <span aria-hidden="true" className={styles.sessionCard_metaIcon}>
        {icon}
      </span>
    ) : null}
    <span>
      {screenReaderLabel ? (
        <span className={styles.sessionCard_srOnly}>{screenReaderLabel} </span>
      ) : null}
      {children}
    </span>
  </span>
);

export type { SessionCardMetaProps };
