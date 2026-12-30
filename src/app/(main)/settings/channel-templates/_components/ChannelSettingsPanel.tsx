'use client';

import { useRef } from 'react';
import { Dialog } from '@ark-ui/react/dialog';

import * as styles from './styles';

import { ModalCloseButton } from '@/components/elements/modal';
import { ScrollArea } from '@/components/elements/scroll-area';

import type { ReactNode, RefObject } from 'react';

type ChannelSettingsPanelProps = {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  title: string;
  /** 開いている間も使う並び。ほかを押すか、ほかへフォーカスが移ると閉じる */
  listRef: RefObject<HTMLElement | null>;
  /** 閉じたあとにフォーカスを戻す、並びの行のボタン */
  returnFocusRef: RefObject<HTMLElement | null>;
  children: ReactNode;
};

/**
 * 編集の面の手前に、保存の段も含めて重ねて開く、チャンネルの設定の面。
 *
 * どの行の設定かを見ながら別の行にも移れるよう、背景を覆わない非モーダルにする。
 */
export const ChannelSettingsPanel = ({
  open,
  onOpenChange,
  title,
  listRef,
  returnFocusRef,
  children,
}: ChannelSettingsPanelProps) => {
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      closeOnInteractOutside
      persistentElements={[() => listRef.current]}
      initialFocusEl={() => closeRef.current}
      finalFocusEl={() => returnFocusRef.current}
      lazyMount
      unmountOnExit
    >
      <Dialog.Positioner className={styles.settingsPanel_positioner}>
        <Dialog.Content className={styles.settingsPanel}>
          <div className={styles.settingsPanel_header}>
            <Dialog.Title asChild>
              <h3 className={styles.section_title} data-user-value>
                {title}
              </h3>
            </Dialog.Title>
            <Dialog.CloseTrigger asChild>
              <ModalCloseButton ref={closeRef} />
            </Dialog.CloseTrigger>
          </div>
          <ScrollArea
            className={styles.settingsPanel_body}
            viewportClassName={styles.settingsPanel_viewport}
          >
            {children}
          </ScrollArea>
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
};

export type { ChannelSettingsPanelProps };
