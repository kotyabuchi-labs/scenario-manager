import { css, cva } from '@/styled-system/css';

/**
 * チェックボックスのルートスタイル
 */
export const checkboxRoot = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    gap: '2',
    cursor: 'pointer',
    _disabled: {
      cursor: 'not-allowed',
      opacity: 'disabled',
    },
  },
  variants: {
    variant: {
      default: {},
      // 絞り込みの選択肢を幅いっぱいの行で縦に並べる（右に件数を置ける）
      list: {
        minH: '10',
        gap: '3',
        px: '3.5',
        py: '1.5',
        borderRadius: 'xl',
        transitionProperty: 'background',
        transitionDuration: 'fast',
        _hover: { bg: 'bg.hover' },
        '&:has(input:focus-visible)': {
          outline: 'focusRing',
          outlineOffset: '0.5',
        },
        '& [data-part=label]': { flex: '1', minW: '0' },
      },
      // 1件ずつが面になった選択肢。選ぶと白い面と枠で強調する
      card: {
        minH: '12',
        gap: '3',
        px: '4',
        py: '2',
        borderRadius: '2xl',
        borderWidth: 'hairline',
        borderStyle: 'solid',
        borderColor: 'transparent',
        bg: 'bg.subtle',
        transitionProperty: 'background',
        transitionDuration: 'fast',
        _hover: { bg: 'bg.card', borderColor: 'border.subtle' },
        _checked: {
          bg: 'bg.cardHover',
          borderColor: 'primary.text',
          // Panda はホバーを選択済みより後に出すので、選択済みの中でホバーを上書きする
          _hover: { bg: 'bg.cardHover', borderColor: 'primary.text' },
        },
        '&:has(input:focus-visible)': {
          outline: 'focusRing',
          outlineOffset: '0.5',
        },
        '& [data-part=label]': {
          flex: '1',
          minW: '0',
          fontSize: 'md',
          fontWeight: 'semibold',
        },
      },
    },
  },
  defaultVariants: { variant: 'default' },
});

/**
 * チェックボックスのコントロール（ボックス）スタイル
 */
export const checkboxControl = cva({
  base: {
    width: '5',
    height: '5',
    borderRadius: 'md',
    borderWidth: 'thin',
    borderStyle: 'solid',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    flexShrink: '0',
    _focusVisible: {
      outlineWidth: 'thin',
      outlineStyle: 'solid',
      outlineColor: 'border.focus',
      outlineOffset: '0.5',
    },
  },
  variants: {
    // グリーントーン: 影なし。チェック時は深緑の塗り、未チェックは白地に枠
    checked: {
      true: {
        backgroundColor: 'primary.default',
        borderColor: 'primary.default',
        color: 'primary.textOnPrimary',
      },
      false: {
        backgroundColor: 'bg.raised',
        borderColor: 'border.control',
      },
    },
    disabled: {
      true: {
        backgroundColor: 'bg.disabled',
        opacity: 'disabled',
      },
    },
  },
  defaultVariants: {
    checked: false,
    disabled: false,
  },
});

/**
 * チェックボックスのラベルスタイル
 */
export const checkboxLabel = cva({
  base: {
    fontSize: 'sm',
    userSelect: 'none',
  },
  variants: {
    disabled: {
      true: {
        color: 'text.placeholder',
      },
      false: {
        color: 'text.body',
      },
    },
  },
  defaultVariants: {
    disabled: false,
  },
});

export const checkboxIcon = css({ color: 'icon.white' });
