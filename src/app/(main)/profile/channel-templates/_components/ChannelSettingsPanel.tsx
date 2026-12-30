'use client';

import { useRef } from 'react';
import { Dialog } from '@ark-ui/react/dialog';

import * as styles from './styles';

import { ModalCloseButton } from '@/components/elements/modal';

import type { ReactNode, RefObject } from 'react';

type ChannelSettingsPanelProps = {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  title: string;
  /** 開いている間も使うもの（並びと保存の段）。ほかを押すか、ほかへフォーカスが移ると閉じる */
  persistentRefs: RefObject<HTMLElement | null>[];
  /** 閉じたあとにフォーカスを戻す、並びの行のボタン */
  returnFocusRef: RefObject<HTMLElement | null>;
  children: ReactNode;
};

/**
 * 並びの右側に重ねて開く、チャンネルの設定の面。
 *
 * どの行の設定かを見ながら別の行にも移れるよう、背景を覆わない非モーダルにする。
 */
export const ChannelSettingsPanel = ({
  open,
  onOpenChange,
  title,
  persistentRefs,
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
      persistentElements={persistentRefs.map((ref) => () => ref.current)}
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
          {children}
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
};

export type { ChannelSettingsPanelProps };
