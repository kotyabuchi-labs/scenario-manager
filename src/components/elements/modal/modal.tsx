'use client';

import { useRef } from 'react';
import { Dialog, type DialogRootProps } from '@ark-ui/react/dialog';
import { Drawer } from '@ark-ui/react/drawer';
import { Portal } from '@ark-ui/react/portal';
import { Warning } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { ModalCloseButton } from './ModalCloseButton';
import * as styles from './styles';
import { useCoarsePointer } from './useCoarsePointer';
import { useVisualViewportBox } from './useVisualViewportBox';

import type { ReactNode, RefObject } from 'react';

type ModalProps = Pick<
  DialogRootProps,
  'role' | 'closeOnInteractOutside' | 'closeOnEscape'
> & {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  onExitComplete?: () => void;
  title: string;
  /** 見出しの右に置くもの（件数の札など）。ダイアログの名前には含めない */
  titleAddon?: ReactNode;
  children: ReactNode;
  trigger?: ReactNode;
  /** 本文に付ける名前。渡すと、操作する要素の無い長い本文もキーボードでスクロールできる */
  bodyLabel?: string;
  /** 本文の下に固定し、スクロールさせないもの。渡すと、スマホのシートでもフッターまで下に固定する */
  pinned?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  mobileSheet?: boolean;
  /** top は上端を固定し、中身の高さが変わっても見出しと入力欄を動かさない。mobileSheet とは組み合わせない。 */
  placement?: 'center' | 'top';
  /** false の間は閉じられない（送信中など）。閉じる要求を親に伝えず、× とハンドルも効かなくする。 */
  dismissible?: boolean;
  showCloseButton?: boolean;
  initialFocus?: 'field' | 'close' | (() => HTMLElement | null);
  /** 閉じたあとにフォーカスを移す要素。null なら、開く前にフォーカスがあった要素に戻す。 */
  finalFocus?: () => HTMLElement | null;
  /** ダイアログの外に出すもの。ダイアログを閉じている間も描く。 */
  outside?: ReactNode;
  description?: ReactNode;
  alert?: ReactNode;
  /** 開いたあとに状態が変わり、閉じるボタンへフォーカスを移したいときに使う。 */
  closeButtonRef?: RefObject<HTMLButtonElement | null>;
};

const FIELD_SELECTOR =
  ':is(input:not([type="hidden"], [type="radio"], [type="checkbox"], [type="button"], [type="submit"], [type="reset"]), textarea, select, [role="combobox"]):not(:disabled, [aria-disabled="true"])';

/** 入力・説明・確認に共通するダイアログ。 */
export const Modal = ({
  open,
  onOpenChange,
  onExitComplete,
  title,
  titleAddon,
  children,
  bodyLabel,
  pinned,
  trigger,
  footer,
  size = 'md',
  mobileSheet = false,
  placement = 'center',
  dismissible = true,
  role = 'dialog',
  showCloseButton = true,
  closeOnInteractOutside = false,
  closeOnEscape = true,
  initialFocus = 'field',
  finalFocus,
  outside,
  description,
  alert,
  closeButtonRef,
}: ModalProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const viewportBox = useVisualViewportBox(open, contentRef);
  const isCoarsePointer = useCoarsePointer();

  const getInitialFocus = () => {
    const fallback = closeRef.current ?? contentRef.current;

    if (typeof initialFocus === 'function') return initialFocus() ?? fallback;
    if (initialFocus === 'close' || isNil(bodyRef.current)) return fallback;

    const fields =
      bodyRef.current.querySelectorAll<HTMLElement>(FIELD_SELECTOR);
    return (
      Array.from(fields).find(
        (field) => !field.closest('[hidden], [inert], [aria-hidden="true"]'),
      ) ?? fallback
    );
  };

  // スマホのシートは指で下げて閉じられる Drawer、それ以外は Dialog。中身は共通
  const Trigger = mobileSheet ? Drawer.Trigger : Dialog.Trigger;
  const Title = mobileSheet ? Drawer.Title : Dialog.Title;
  const CloseTrigger = mobileSheet ? Drawer.CloseTrigger : Dialog.CloseTrigger;
  const Description = mobileSheet ? Drawer.Description : Dialog.Description;
  // 閉じる要求を断ると、指で下げたシートがその位置で止まる（Ark の Drawer は親が閉じるのを待つ）。
  // 断るのではなく、閉じられない間は閉じる操作そのものを効かなくする
  const rootProps = {
    open,
    onOpenChange: (details: { open: boolean }) => {
      if (dismissible || details.open) onOpenChange(details);
    },
    onExitComplete,
    role,
    closeOnInteractOutside: dismissible && closeOnInteractOutside,
    closeOnEscape: dismissible && closeOnEscape,
    restoreFocus: true,
    lazyMount: true,
    unmountOnExit: true,
    initialFocusEl: getInitialFocus,
    finalFocusEl: finalFocus,
  };

  // 開いていなくても出すもの
  const triggerElement = (
    <>
      {trigger ? <Trigger asChild>{trigger}</Trigger> : null}
      {outside}
    </>
  );

  const isPinned = !isNil(pinned);
  const frame = (
    <>
      <header className={styles.header}>
        <Title className={styles.title}>{title}</Title>
        {titleAddon}
        {showCloseButton ? (
          <CloseTrigger asChild>
            <ModalCloseButton
              disabled={!dismissible}
              ref={(node) => {
                closeRef.current = node;
                if (closeButtonRef) closeButtonRef.current = node;
              }}
            />
          </CloseTrigger>
        ) : null}
      </header>
      <div className={styles.scrollArea({ mobileSheet })}>
        <div
          ref={bodyRef}
          className={styles.body({ mobileSheet, isPinned })}
          {...(isNil(bodyLabel)
            ? {}
            : { role: 'group', tabIndex: 0, 'aria-label': bodyLabel })}
        >
          {isNil(description) ? null : (
            <Description asChild>
              <div className={styles.description}>{description}</div>
            </Description>
          )}
          {children}
        </div>
        {isPinned ? (
          <>
            {mobileSheet ? <hr className={styles.pinnedDivider} /> : null}
            <div className={styles.pinned}>{pinned}</div>
          </>
        ) : null}
        {alert ? (
          <div className={styles.alert} role="alert">
            <Warning size={16} className={styles.alertIcon} aria-hidden />
            <span>{alert}</span>
          </div>
        ) : null}
        {footer ? <footer className={styles.footer}>{footer}</footer> : null}
      </div>
    </>
  );

  if (mobileSheet) {
    return (
      <Drawer.Root {...rootProps}>
        {triggerElement}
        <Portal>
          <Drawer.Backdrop className={styles.backdrop} />
          <Drawer.Positioner
            className={styles.positioner({ mobileSheet })}
            // biome-ignore lint/plugin: 見えている範囲（キーボードを除く）の位置と高さを CSS 変数で渡す
            style={viewportBox}
          >
            {/* 指で操作するときは面のどこからでも下げられる（入力欄・スクロール途中・文字の選択中は Ark が除く）。
                マウスでは本文の選択やダイアログの見た目と取り合わないよう、ハンドルだけにする */}
            <Drawer.Content
              ref={contentRef}
              draggable={dismissible && isCoarsePointer}
              className={styles.content({ size, mobileSheet })}
            >
              {dismissible ? (
                <Drawer.Grabber className={styles.sheetGrabber}>
                  <Drawer.GrabberIndicator
                    className={styles.sheetGrabberIndicator}
                  />
                </Drawer.Grabber>
              ) : (
                <div className={styles.sheetGrabber} data-disabled="">
                  <div className={styles.sheetGrabberIndicator} />
                </div>
              )}
              {frame}
            </Drawer.Content>
          </Drawer.Positioner>
        </Portal>
      </Drawer.Root>
    );
  }

  return (
    <Dialog.Root {...rootProps}>
      {triggerElement}
      <Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Positioner
          className={styles.positioner({ placement })}
          // biome-ignore lint/plugin: 見えている範囲（キーボードを除く）の位置と高さを CSS 変数で渡す
          style={viewportBox}
        >
          <Dialog.Content
            ref={contentRef}
            className={styles.content({ size, mobileSheet })}
          >
            {frame}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
};
