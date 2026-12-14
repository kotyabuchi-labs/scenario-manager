'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@ark-ui/react/dialog';
import { Portal } from '@ark-ui/react/portal';
import { ListBullets } from '@phosphor-icons/react/ssr';

import * as styles from './tocStyles';

import { SectionToc, type TocSection } from '@/components/blocks/SectionToc';
import { Button } from '@/components/elements/button/button';
import { ModalCloseButton } from '@/components/elements/modal';

import type { RefObject } from 'react';

type BrowsePanelTocProps = {
  sections: TocSection[];
  titleRef: RefObject<HTMLHeadingElement | null>;
};

/** 詳細パネルが狭いときに、下から開く目次を表示する。 */
export const BrowsePanelToc = ({ sections, titleRef }: BrowsePanelTocProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const tocRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const toc = tocRef.current;
    if (!isOpen || !toc || typeof ResizeObserver === 'undefined') return;

    // 右列に切り替わった後は、ポータル側のダイアログも閉じる。
    const observer = new ResizeObserver(() => {
      if (getComputedStyle(toc).display === 'none') setIsOpen(false);
    });
    observer.observe(toc);
    return () => observer.disconnect();
  }, [isOpen]);

  return (
    <div ref={tocRef} className={styles.mobileToc} data-browse-panel-detail-toc>
      <Dialog.Root
        open={isOpen}
        onOpenChange={(details) => setIsOpen(details.open)}
        closeOnInteractOutside
        lazyMount
        unmountOnExit
        initialFocusEl={() => drawerRef.current}
        finalFocusEl={() => {
          const toc = tocRef.current;
          return toc && getComputedStyle(toc).display === 'none'
            ? titleRef.current
            : triggerRef.current;
        }}
      >
        <Dialog.Trigger asChild>
          <Button
            ref={triggerRef}
            size="sm"
            variant="outline"
            status="secondary"
          >
            <ListBullets size={16} aria-hidden="true" />
            目次
          </Button>
        </Dialog.Trigger>
        <Portal>
          <Dialog.Backdrop className={styles.drawerBackdrop} />
          <Dialog.Positioner className={styles.drawerPositioner}>
            <Dialog.Content ref={drawerRef} className={styles.drawerContent}>
              <div className={styles.drawerHeader}>
                <Dialog.Title className={styles.tocTitle}>目次</Dialog.Title>
                <Dialog.CloseTrigger asChild>
                  <ModalCloseButton aria-label="目次を閉じる" />
                </Dialog.CloseTrigger>
              </div>
              <div
                onClickCapture={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest('a[href^="#"]')
                  ) {
                    setIsOpen(false);
                  }
                }}
              >
                <SectionToc sections={sections} />
              </div>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </div>
  );
};
