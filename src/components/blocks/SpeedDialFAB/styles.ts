import { css, cva } from '@/styled-system/css';

/** Desktop-only container: hidden on mobile, fixed bottom-right */
export const speedDialFAB_container = css({
  position: 'fixed',
  bottom: '8',
  right: '8',
  zIndex: 'fixed',
  display: 'none',
  md: {
    display: 'block',
  },
});

export const speedDialFAB_fab = css({
  position: 'relative',
  zIndex: 'floatingControl',
  width: '14',
  height: '14',
  borderRadius: 'full',
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxShadow: 'button.primary',
  cursor: 'pointer',
  border: 'none',
  _hover: {
    boxShadow: 'button.primaryHover',
  },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const speedDialFAB_overlay = cva({
  base: {
    position: 'fixed',
    inset: '0',
    zIndex: 'raised',
    bg: 'overlay.backdrop',
    border: 'none',
    appearance: 'none',
    cursor: 'default',
    p: '0',
    // biome-ignore lint/plugin: FAB を閉じた状態では、全画面の背景ボタンを透過させる。
    opacity: '[0]',
    pointerEvents: 'none',
    transitionProperty: '[opacity]',
    transitionDuration: 'normal',
  },
  variants: {
    visible: {
      true: {
        // biome-ignore lint/plugin: FAB の展開時は背後を覆う背景色を元の濃さで表示する。
        opacity: '[1]',
        pointerEvents: 'auto',
      },
      false: {},
    },
  },
  defaultVariants: { visible: false },
});

export const speedDialFAB_menu = cva({
  base: {
    position: 'absolute',
    bottom: '[calc(100% + 8px)]',
    right: '0',
    zIndex: 'localOverlay',
    width: '72',
    maxW: '[calc(100vw - 32px)]',
    maxH: '[60dvh]',
    overflowY: 'auto',
    bg: 'bg.card',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderColor: 'border.subtle',
    borderRadius: 'xl',
    boxShadow: 'card.default',
    px: '2',
    py: '2',
    // biome-ignore lint/plugin: デスクトップの操作メニューを閉じるときは、下に移動しながら完全に消す。
    opacity: '[0]',
    visibility: 'hidden',
    pointerEvents: 'none',
    transform: 'translateY(8px)',
    transitionProperty: '[opacity,transform,visibility]',
    transitionDuration: 'normal',
    transitionTimingFunction: 'ease-out',
  },
  variants: {
    visible: {
      true: {
        // biome-ignore lint/plugin: 操作メニューを開き切った位置で項目を完全に表示する。
        opacity: '[1]',
        visibility: 'visible',
        // 開くときは待たずに見える状態にする。遷移の始まりは隠れた扱いで、項目にフォーカスを移せない
        transitionProperty: '[opacity,transform]',
        pointerEvents: 'auto',
        transform: 'translateY(0)',
      },
      false: {},
    },
  },
  defaultVariants: { visible: false },
});

/** FAB icon animation (used by SpeedDialFAB) */
export const speedDialFAB_fabIcon = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'transform',
    transitionDuration: 'normal',
    transitionTimingFunction: 'ease-in-out',
  },
  variants: {
    open: {
      true: {
        transform: 'rotate(90deg)',
      },
      false: {
        transform: 'rotate(0deg)',
      },
    },
  },
  defaultVariants: {
    open: false,
  },
});

/** Shared: menu item style (used by SpeedDialPanel) */
export const speedDialFAB_menuItem = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  px: '3',
  py: '3',
  minH: '11',
  '@media (max-width: 767px)': {
    py: '2',
    minH: '10',
  },
  borderRadius: 'lg',
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'medium',
  cursor: 'pointer',
  border: 'none',
  width: 'full',
  textAlign: 'left',
  bg: 'transparent',
  textDecoration: 'none',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  _hover: {
    bg: 'primary.subtleHover',
    color: 'text.title',
  },
  _focusVisible: { outline: 'focusRing' },
});

/** Shared: menu item icon color */
export const speedDialFAB_menuIcon = css({
  color: 'icon.primary',
  flexShrink: '0',
});

/** Shared: divider style (used by SpeedDialPanel) */
export const speedDialFAB_divider = css({
  borderTopWidth: 'hairline',
  borderTopStyle: 'solid',
  borderTopColor: 'border.subtle',
  mx: '2',
  my: '0.5',
});
