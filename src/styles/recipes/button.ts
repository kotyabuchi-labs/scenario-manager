import { defineRecipe } from '@pandacss/dev';

/**
 * ボタンレシピ - 画面設計準拠
 *
 * バリアント:
 * - variant: solid, subtle, ghost, outline, text（塗り方）
 * - status: primary（ブランド色）, secondary（ニュートラル）, danger（危険）, success（操作が済んだ）
 */
export const button = defineRecipe({
  className: 'button',
  jsx: ['Button', 'IconButton', 'LinkButton', 'SubmitButton'],
  base: {
    alignItems: 'center',
    appearance: 'none',
    cursor: 'pointer',
    display: 'inline-flex',
    fontWeight: 'medium',
    fontFamily: 'body',
    isolation: 'isolate',
    minWidth: 'fit-content',
    justifyContent: 'center',
    outline: 'none',
    position: 'relative',
    transitionDuration: 'fast',
    transitionProperty: 'background, border-color, color, box-shadow, opacity',
    transitionTimingFunction: 'ease-out',
    userSelect: 'none',
    verticalAlign: 'middle',
    whiteSpace: 'nowrap',
    gap: '2',
    _focusVisible: {
      outlineWidth: 'thin',
      outlineStyle: 'solid',
      outlineColor: 'primary.default',
      outlineOffset: '0.5',
    },
    _disabled: {
      cursor: 'not-allowed',
      opacity: 'disabled',
      bg: 'button.disabledBg',
      color: 'button.disabledText',
      boxShadow: 'none',
      _hover: {
        bg: 'button.disabledBg',
        color: 'button.disabledText',
      },
    },
    _hidden: {
      display: 'none',
    },
  },
  variants: {
    /** スタイルバリアント */
    variant: {
      // Solid: 塗りつぶし
      solid: {},
      // Subtle: 薄い背景
      subtle: {
        borderWidth: 'hairline',
        borderStyle: 'solid',
        borderColor: 'transparent',
      },
      // Ghost: 背景なし
      ghost: {},
      text: {},
      // Outline: 枠線のみ
      outline: {
        borderWidth: 'hairline',
        borderStyle: 'solid',
        borderColor: 'border.subtle',
      },
    },
    /** カラーステータス */
    status: {
      primary: {},
      secondary: {},
      danger: {},
      // 押した操作が済んだことを示す。どのスタイルでも同じ見た目にする
      success: { bg: 'success.subtle', color: 'text.success' },
    },
    /** サイズ */
    size: {
      xs: {
        h: 'control.xs',
        minW: 'control.xs',
        borderRadius: 'xl',
        fontSize: 'sm',
        px: '3',
        '& :where(svg)': {
          width: '4',
          height: '4',
        },
      },
      sm: {
        h: 'control.sm',
        minW: 'control.sm',
        borderRadius: 'control.sm',
        fontSize: 'sm',
        px: '4',
        '& :where(svg)': {
          width: '4',
          height: '4',
        },
      },
      md: {
        h: 'control.md',
        minW: 'control.md',
        borderRadius: 'control.md',
        fontSize: 'sm',
        px: '5',
        '& :where(svg)': {
          width: '4',
          height: '4',
        },
      },
      lg: {
        h: 'control.lg',
        minW: 'control.lg',
        borderRadius: 'control.lg',
        fontSize: 'sm',
        px: '5',
        '& :where(svg)': {
          width: '4',
          height: '4',
        },
      },
    },
  },
  compoundVariants: [
    {
      variant: 'text',
      css: {
        bg: 'transparent',
        color: 'text.body',
        fontSize: 'supporting',
        fontWeight: 'normal',
        px: '1',
        gap: '1.5',
        '& :where(svg)': { width: '3.5', height: '3.5' },
        _hover: { textDecoration: 'underline' },
      },
    },
    {
      variant: 'subtle',
      css: {
        _expanded: { borderColor: 'border.primary' },
      },
    },
    // Solid + Primary
    {
      variant: 'solid',
      status: 'primary',
      css: {
        bg: 'button.primaryBg',
        color: 'button.primaryText',
        fontWeight: 'semibold',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'button.primaryBgHover',
          },
        },
      },
    },
    // Solid + Secondary
    {
      variant: 'solid',
      status: 'secondary',
      css: {
        bg: 'button.secondaryBg',
        color: 'button.secondaryText',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'button.secondaryBgHover',
          },
        },
      },
    },
    // Solid + Danger
    {
      variant: 'solid',
      status: 'danger',
      css: {
        bg: 'button.destructiveBg',
        color: 'button.destructiveText',
        fontWeight: 'semibold',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'button.destructiveBgHover',
          },
        },
      },
    },
    // Subtle + Primary
    {
      variant: 'subtle',
      status: 'primary',
      css: {
        bg: 'primary.subtleHover',
        color: 'primary.default',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'primary.subtle',
          },
        },
      },
    },
    // Subtle + Secondary
    {
      variant: 'subtle',
      status: 'secondary',
      css: {
        // 半透明のパネルの上でも面と見分けられるよう、下地より一段濃く見える半透明の地にする。
        bg: 'bg.tint',
        color: 'button.subtleText',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'bg.card',
            borderColor: 'border.subtle',
            _expanded: { borderColor: 'border.primary' },
          },
        },
      },
    },
    // Subtle + Danger
    {
      variant: 'subtle',
      status: 'danger',
      css: {
        bg: 'error.subtle',
        color: 'error.text',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'error.subtleHover',
          },
        },
      },
    },
    // Ghost + Primary
    {
      variant: 'ghost',
      status: 'primary',
      css: {
        bg: 'transparent',
        color: 'primary.default',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            color: 'primary.hover',
          },
        },
      },
    },
    // Ghost + Secondary
    {
      variant: 'ghost',
      status: 'secondary',
      css: {
        bg: 'transparent',
        color: 'button.ghostText',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            color: 'button.ghostTextHover',
          },
        },
      },
    },
    // Ghost + Danger
    {
      variant: 'ghost',
      status: 'danger',
      css: {
        bg: 'transparent',
        color: 'error.text',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            color: 'error.hover',
          },
        },
      },
    },
    // Outline + Primary
    {
      variant: 'outline',
      status: 'primary',
      css: {
        bg: 'button.secondaryBg',
        color: 'primary.default',
        borderColor: 'border.primary',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'primary.subtleHover',
            borderColor: 'border.primaryHover',
          },
        },
      },
    },
    // Outline + Secondary
    {
      variant: 'outline',
      status: 'secondary',
      css: {
        bg: 'button.secondaryBg',
        color: 'button.secondaryText',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'button.secondaryBgHover',
          },
        },
      },
    },
    // Outline + Danger
    {
      variant: 'outline',
      status: 'danger',
      css: {
        bg: 'white',
        color: 'error.text',
        _hover: {
          '&:not([disabled],[aria-disabled=true])': {
            bg: 'error.subtleHover',
          },
        },
      },
    },
  ],
  defaultVariants: {
    variant: 'solid',
    status: 'primary',
    size: 'md',
  },
});
