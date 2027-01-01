import { selectAnatomy } from '@ark-ui/react/select';
import { defineSlotRecipe } from '@pandacss/dev';

import {
  controlSizes,
  fieldBorder,
  fieldFocus,
  fieldSurface,
  triggerInvalid,
} from '../control';

/**
 * Select スロットレシピ - 画面設計準拠
 */
export const select = defineSlotRecipe({
  className: 'select',
  slots: selectAnatomy.keys(),
  base: {
    root: {
      display: 'flex',
      flexDirection: 'column',
      gap: '1',
      w: 'full',
    },
    trigger: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      w: 'full',
      px: '3',
      gap: '2',
      ...fieldBorder,
      color: 'text.body',
      fontSize: 'sm',
      fontFamily: 'body',
      cursor: 'pointer',
      transition: 'all {durations.fast} {easings.standardOut}',
      _focusVisible: { outline: 'focusRing' },
      _disabled: {
        opacity: 'disabled',
        cursor: 'not-allowed',
      },
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      '& [data-placeholder]': {
        color: 'text.secondary',
      },
      // 先頭アイコン（prefix）
      '& [data-prefix]': {
        display: 'inline-flex',
        flexShrink: 0,
        color: 'icon.muted',
      },
      '& [data-note]': {
        flexShrink: 0,
        fontSize: 'xs',
        color: 'text.secondary',
      },
    },
    valueText: {
      // prefix があっても値を左詰めで indicator を右端に保つ
      flex: '1 1 auto',
      textAlign: 'left',
      overflow: 'hidden',
      whiteSpace: 'nowrap',
      textOverflow: 'ellipsis',
      minW: '0',
    },
    indicator: {
      color: 'icon.muted',
      transition: 'transform {durations.fast} {easings.standardOut}',
      // 開いているダイアログの中でも、開いたのがこの部品のときだけ回す
      '[data-part=trigger][data-state=open] &': {
        transform: 'rotate(180deg)',
      },
    },
    positioner: {},
    content: {
      display: 'flex',
      flexDirection: 'column',
      zIndex: 'dropdown',
      bg: 'bg.raised',
      borderRadius: 'lg',
      boxShadow: 'menu.default',
      p: '1',
      gap: '0',
      outline: 'none',
      maxH: 'popoverMaxHeight',
      overflowY: 'auto',
      _hidden: {
        display: 'none',
      },
    },
    item: {
      display: 'flex',
      alignItems: 'center',
      px: '3',
      py: '2',
      gap: '2',
      fontSize: 'sm',
      color: 'text.body',
      cursor: 'pointer',
      borderRadius: 'sm',
      transition: 'background-color {durations.faster} {easings.standardOut}',
      _hover: {
        bg: 'bg.sunken',
      },
      _highlighted: {
        bg: 'bg.sunken',
      },
      _selected: {
        bg: 'primary.subtle',
        color: 'primary.text',
        fontWeight: 'medium',
        _hover: { bg: 'primary.subtleStrong' },
        _highlighted: { bg: 'primary.subtleStrong' },
      },
      _disabled: {
        opacity: 'disabled',
        cursor: 'not-allowed',
        _hover: {
          bg: 'transparent',
        },
      },
      '& [data-note]': {
        ml: 'auto',
        fontSize: 'xs',
        fontWeight: 'normal',
        color: 'text.secondary',
      },
      // 名前と説明の2行
      '& [data-lines]': {
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5',
        minW: '0',
      },
      '& [data-description]': {
        fontSize: 'xs',
        fontWeight: 'normal',
        color: 'text.secondary',
      },
      // マルチセレクト: チェックアイコン表示切替
      '& [data-icon=unchecked]': {
        display: 'inline-flex',
        color: 'text.body',
      },
      '& [data-icon=checked]': {
        display: 'none',
      },
      '&[data-state=checked] [data-icon=unchecked]': {
        display: 'none',
      },
      '&[data-state=checked] [data-icon=checked]': {
        display: 'inline-flex',
        color: 'primary.text',
      },
      // マルチセレクト: 連続選択グルーピング（角丸除去）
      '[data-multiple] &[data-state=checked]:has(+ [data-state=checked])': {
        borderBottomLeftRadius: 'square',
        borderBottomRightRadius: 'square',
      },
      '[data-multiple] [data-state=checked] + &[data-state=checked]': {
        borderTopLeftRadius: 'square',
        borderTopRightRadius: 'square',
      },
    },
    itemIndicator: {
      color: 'primary.text',
    },
    itemGroupLabel: {
      px: '3',
      pt: '2',
      pb: '0.5',
      fontSize: 'xs',
      fontWeight: 'semibold',
      color: 'text.secondary',
    },
  },
  variants: {
    size: {
      xs: { trigger: controlSizes.xs },
      sm: { trigger: controlSizes.sm },
      md: { trigger: controlSizes.md },
      lg: { trigger: controlSizes.lg },
    },
    variant: {
      form: {
        trigger: {
          ...fieldSurface,
          _hover: {
            '&:where(:not([disabled]))': { bg: 'bg.fieldHover' },
          },
        },
      },
      minimal: {
        trigger: {
          bg: 'white',
          _hover: {
            bg: 'bg.sunken',
          },
          _disabled: {
            bg: 'bg.disabled',
          },
        },
      },
      // 並び替えなど、補助操作向けの沈んだ面。
      subtle: {
        trigger: {
          bg: 'bg.sunken',
          color: 'button.subtleText',
          _hover: {
            '&:not([disabled])': {
              bg: 'bg.card',
              borderColor: 'border.subtle',
            },
          },
        },
      },
    },
    focusStyle: {
      ring: { trigger: triggerInvalid },
      field: {
        trigger: {
          // トリガーはボタンなので、マウスで選んだ後に戻ってきたフォーカスでは示さない
          _focusVisible: fieldFocus,
          ...triggerInvalid,
        },
      },
    },
  },
  defaultVariants: {
    variant: 'form',
    size: 'md',
    focusStyle: 'ring',
  },
});
