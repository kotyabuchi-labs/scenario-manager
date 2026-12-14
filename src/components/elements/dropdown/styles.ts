import { css, cva } from '@/styled-system/css';

/**
 * Dropdownのルートスタイル
 */
export const dropdownRoot = css({
  position: 'relative',
  display: 'inline-block',
});

/**
 * Dropdownのトリガーボタンスタイル
 */
export const dropdownTrigger = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  px: '3',
  py: '2',
  bg: 'white',
  borderRadius: 'md',
  boxShadow: 'input.default',
  fontSize: 'sm',
  cursor: 'pointer',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  _hover: {
    bg: 'bg.sunken',
  },
  _focusVisible: {
    outlineWidth: 'thin',
    outlineStyle: 'solid',
    outlineColor: 'border.focus',
    outlineOffset: '0.5',
  },
});

/**
 * Dropdownのメニュースタイル
 */
export const dropdownMenu = css({
  position: 'absolute',
  top: '[100%]',
  left: '0',
  mt: '1',
  bg: 'white',
  borderRadius: 'md',
  boxShadow: 'menu.default',
  p: '1',
  minW: '40',
  zIndex: 'localDropdown',
});

/**
 * Dropdownのメニューアイテムスタイル
 */
export const dropdownItem = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    w: 'full',
    px: '3',
    py: '2',
    borderRadius: 'sm',
    fontSize: 'sm',
    textAlign: 'left',
    cursor: 'pointer',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    _hover: {
      bg: 'bg.sunken',
    },
    _focusVisible: {
      bg: 'bg.sunken',
    },
  },
  variants: {
    selected: {
      true: {
        bg: 'primary.subtle',
        color: 'primary.text',
        fontWeight: 'medium',
        _hover: {
          bg: 'primary.subtleStrong',
        },
        _focusVisible: {
          bg: 'primary.subtleStrong',
        },
      },
      false: {
        bg: 'transparent',
        color: 'text.body',
      },
    },
    disabled: {
      true: {
        cursor: 'not-allowed',
        color: 'text.placeholder',
        opacity: 'disabled',
        _hover: {
          bg: 'transparent',
        },
      },
    },
  },
  defaultVariants: {
    selected: false,
    disabled: false,
  },
});
