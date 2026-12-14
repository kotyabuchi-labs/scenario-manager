'use client';

import { useId } from 'react';

import * as styles from './SessionPagePanel/styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';

import type { PropsWithChildren, ReactNode } from 'react';

/** セッション・募集・履歴で共通のページ見出しとコンテンツ面。 */
export const SessionPagePanel = ({
  title,
  description,
  headingAction,
  actions,
  children,
}: PropsWithChildren<{
  title: string;
  description?: string;
  headingAction?: ReactNode;
  actions?: ReactNode;
}>) => {
  const titleId = useId();
  const { isDetailOpen } = useTwoPaneState();

  return (
    <BrowsePanel layout="list" aria-labelledby={titleId}>
      <div className={styles.page_content}>
        <BrowsePanelHeader
          id={titleId}
          layout="list"
          level={isDetailOpen ? 'h2' : 'h1'}
          title={title}
          titleAddon={headingAction}
          {...(description ? { description } : {})}
          actions={actions}
        />
        <div className={styles.page_results}>{children}</div>
      </div>
    </BrowsePanel>
  );
};
