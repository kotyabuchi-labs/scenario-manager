import * as styles from '../styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { PropsWithChildren, ReactNode } from 'react';

type SessionDetailFrameProps = PropsWithChildren<{
  aside: ReactNode;
  asideBelowContent?: boolean;
  backBar: ReactNode;
  mobileToc?: ReactNode;
  intro: ReactNode;
}>;

/** セッション詳細と読み込み時の外枠をそろえる。 */
export const SessionDetailFrame = ({
  aside,
  asideBelowContent = false,
  backBar,
  mobileToc,
  intro,
  children,
}: SessionDetailFrameProps) => {
  const asidePanel = (
    <aside
      aria-label="セッションの案内"
      data-browse-panel-detail-aside
      className={styles.detailAside({ showOnNarrow: asideBelowContent })}
    >
      {aside}
    </aside>
  );

  return (
    <BrowsePanel layout="detail" fixedHeader={backBar}>
      <div className={styles.detailLayout}>
        {mobileToc}
        <article className={styles.detailArticle}>
          <div className={styles.detailSectionStack}>{intro}</div>
          {asideBelowContent ? null : asidePanel}
          <div className={styles.detailSectionStack}>{children}</div>
          {asideBelowContent ? asidePanel : null}
        </article>
      </div>
    </BrowsePanel>
  );
};
