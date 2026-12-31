'use client';

import { useId, useRef } from 'react';
import { Dialog } from '@ark-ui/react/dialog';
import { Portal } from '@ark-ui/react/portal';
import { ArrowLeft } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { browseCompactBackLink } from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { ModalCloseButton } from '@/components/elements/modal';

import type { ReactNode } from 'react';
import type { WorkspaceHeading } from '../workspaceLayoutProps';

type WorkspaceLayoutFrameProps = {
  heading?: WorkspaceHeading | undefined;
  main: ReactNode;
  sidebar: ReactNode;
  sidebarTitle: string;
  hideMobileTitle?: boolean;
  mobileSidebarOpen: boolean;
  onMobileSidebarOpenChange: (open: boolean) => void;
};

export const WorkspaceLayoutFrame = ({
  heading,
  main,
  sidebar,
  sidebarTitle,
  hideMobileTitle = false,
  mobileSidebarOpen,
  onMobileSidebarOpenChange,
}: WorkspaceLayoutFrameProps) => {
  const headingId = useId();
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  return (
    <>
      <div className={styles.workspace}>
        <section
          className={styles.workspaceMain}
          aria-labelledby={heading ? headingId : undefined}
        >
          {heading ? (
            <header className={styles.workspaceHeading}>
              <Link className={browseCompactBackLink} href={heading.backHref}>
                <ArrowLeft
                  className={styles.workspaceHeadingIcon}
                  aria-hidden="true"
                />
                セッション詳細に戻る
              </Link>
              <div className={styles.workspaceTitleRow}>
                <h1 id={headingId} className={styles.workspaceTitle}>
                  {heading.title}
                </h1>
                {isNil(heading.badge) ? null : (
                  <Badge size="sm" variant="warning">
                    {heading.badge}
                  </Badge>
                )}
                <p className={styles.workspaceDescription}>
                  <span>{heading.sessionName}</span>
                  {isNil(heading.description) ? null : (
                    <>
                      <span aria-hidden="true"> ・ </span>
                      <span>{heading.description}</span>
                    </>
                  )}
                </p>
              </div>
            </header>
          ) : null}
          {main}
        </section>

        <aside className={styles.desktopSidebar} aria-label={sidebarTitle}>
          {sidebar}
        </aside>
      </div>

      <Dialog.Root
        open={mobileSidebarOpen}
        onOpenChange={(details) => onMobileSidebarOpenChange(details.open)}
        closeOnInteractOutside
        unmountOnExit
        initialFocusEl={() => mobileDrawerRef.current}
      >
        <Portal>
          <Dialog.Backdrop className={styles.mobileDrawerBackdrop} />
          <Dialog.Positioner className={styles.mobileDrawerPositioner}>
            <Dialog.Content
              ref={mobileDrawerRef}
              className={styles.mobileDrawerContent}
            >
              <div className={styles.mobileDrawerHandle} aria-hidden="true">
                <div className={styles.mobileDrawerHandleBar} />
              </div>
              <header className={styles.mobileDrawerHeader}>
                <Dialog.Title
                  asChild={hideMobileTitle}
                  className={
                    hideMobileTitle
                      ? styles.mobileDrawerTitleHidden
                      : styles.mobileDrawerTitle
                  }
                >
                  {hideMobileTitle ? <span>{sidebarTitle}</span> : sidebarTitle}
                </Dialog.Title>
                <Dialog.CloseTrigger asChild>
                  <ModalCloseButton />
                </Dialog.CloseTrigger>
              </header>
              <div className={styles.mobileDrawerBody}>{sidebar}</div>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  );
};
