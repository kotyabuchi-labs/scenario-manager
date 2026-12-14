import * as styles from './styles';

import type { ReactNode, Ref } from 'react';

type BrowsePanelHeaderProps = {
  id?: string;
  level?: 'h1' | 'h2';
  headingRef?: Ref<HTMLHeadingElement>;
  tabIndex?: -1;
  title: ReactNode;
  layout?: 'filter' | 'list' | 'compact' | 'detail';
  titleAddon?: ReactNode;
  actions?: ReactNode;
  description?: string;
  backLink?: ReactNode;
  summary?: ReactNode;
};

/** パネルの見出しと、件数・操作・説明を表示する。 */
export const BrowsePanelHeader = ({
  id,
  level: Heading = 'h2',
  headingRef,
  tabIndex,
  title,
  layout = 'filter',
  titleAddon,
  actions,
  description,
  backLink,
  summary,
}: BrowsePanelHeaderProps) => {
  const rowClassName = styles.headingRow({ layout });
  const headingElement = (
    <Heading
      id={id}
      ref={headingRef}
      tabIndex={headingRef ? -1 : tabIndex}
      className={styles.heading({ layout })}
    >
      {title}
    </Heading>
  );
  // 行を上端でそろえる list でも、件数などは見出しの文字の高さの中央に置く
  const heading = titleAddon ? (
    <div className={styles.headingGroup}>
      {headingElement}
      {titleAddon}
    </div>
  ) : (
    headingElement
  );

  if (layout === 'compact') {
    return (
      <header className={styles.compactHeader}>
        {backLink}
        <div className={rowClassName}>
          <div className={styles.compactHeading}>{heading}</div>
          {actions}
        </div>
        {summary ? (
          <div className={styles.compactSummary}>
            {typeof summary === 'string' ? (
              <p className={styles.compactSummaryText}>{summary}</p>
            ) : (
              summary
            )}
          </div>
        ) : null}
      </header>
    );
  }

  return (
    <header className={rowClassName}>
      {description ? (
        <div className={styles.headingWithDescription}>
          <div className={rowClassName}>{heading}</div>
          <p className={styles.description}>{description}</p>
        </div>
      ) : (
        heading
      )}
      {actions ? <div className={styles.actionSpacer} /> : null}
      {actions}
    </header>
  );
};
