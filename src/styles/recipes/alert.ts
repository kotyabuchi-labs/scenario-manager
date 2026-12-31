import { defineSlotRecipe } from '@pandacss/dev';

/**
 * アラートレシピ - 画面設計準拠
 */
export const alert = defineSlotRecipe({
  className: 'alert',
  slots: [
    'root',
    'content',
    'icon',
    'title',
    'description',
    'action',
    'actionButton',
  ],
  base: {
    root: {
      borderRadius: 'xl',
      display: 'flex',
      gap: '4',
      px: '4',
      py: '3',
      width: 'full',
      alignItems: 'center',
    },
    icon: {
      flexShrink: '0',
    },
    content: {
      display: 'flex',
      flexDirection: 'column',
      flexGrow: '1',
      gap: '1',
    },
    title: {
      fontWeight: 'semibold',
      fontSize: 'sm',
    },
    description: {
      fontSize: 'sm',
      opacity: 'hover',
    },
    actionButton: {
      flexShrink: '0',
      width: '6',
      height: '6',
      cursor: 'pointer',
      transition: 'opacity {durations.fast} {easings.standardOut}',
      opacity: '0.7',
      _hover: {
        opacity: '1',
      },
    },
  },
  variants: {
    variant: {
      // ソフト: 背景色で表現（ボーダーなし）
      soft: {},
      // サブトル: より薄い背景（ボーダーなし）
      subtle: {},
      // アウトライン: 背景なし + 左ボーダー
      outline: {},
    },
    status: {
      info: {},
      success: {},
      warning: {},
      danger: {},
    },
    // 文の下にボタンがあるときは、印と閉じるボタンを文の行にそろえる
    hasNextStep: {
      true: {
        root: { alignItems: 'flex-start' },
        content: { alignItems: 'flex-start', gap: '2' },
      },
    },
    hasAction: {
      true: {
        root: {
          cursor: 'pointer',
        },
      },
    },
  },
  compoundVariants: [
    // Soft variants - 背景色 + テキスト色
    {
      variant: 'soft',
      status: 'info',
      css: {
        root: {
          bg: 'primary.subtle',
          color: 'primary.text',
        },
        icon: {
          color: 'primary.default',
        },
      },
    },
    {
      variant: 'soft',
      status: 'success',
      css: {
        root: {
          bg: 'primary.subtle',
          color: 'primary.text',
        },
        icon: {
          color: 'primary.default',
        },
      },
    },
    {
      variant: 'soft',
      status: 'warning',
      css: {
        root: {
          bg: 'warning.subtle',
          color: 'warning.text',
        },
        icon: {
          color: 'warning.default',
        },
      },
    },
    {
      variant: 'soft',
      status: 'danger',
      css: {
        root: {
          bg: 'error.subtle',
          color: 'error.text',
        },
        icon: {
          color: 'error.default',
        },
      },
    },
    // Subtle variants - より薄い背景
    {
      variant: 'subtle',
      status: 'info',
      css: {
        root: {
          bg: 'primary.subtleHover',
          color: 'primary.text',
        },
        icon: {
          color: 'primary.default',
        },
      },
    },
    {
      variant: 'subtle',
      status: 'success',
      css: {
        root: {
          bg: 'primary.subtleHover',
          color: 'primary.text',
        },
        icon: {
          color: 'primary.default',
        },
      },
    },
    {
      variant: 'subtle',
      status: 'warning',
      css: {
        root: {
          bg: 'warning.subtle',
          color: 'warning.text',
        },
        icon: {
          color: 'warning.default',
        },
      },
    },
    {
      variant: 'subtle',
      status: 'danger',
      css: {
        root: {
          bg: 'error.subtleHover',
          color: 'error.text',
        },
        icon: {
          color: 'error.default',
        },
      },
    },
    // Outline variants - 左ボーダーのみ
    {
      variant: 'outline',
      status: 'info',
      css: {
        root: {
          bg: 'primary.subtleHover',
          borderLeftWidth: 'medium',
          borderLeftStyle: 'solid',
          borderColor: 'primary.default',
          borderRadius: 'none',
          borderTopRightRadius: 'lg',
          borderBottomRightRadius: 'lg',
          color: 'primary.text',
        },
        icon: {
          color: 'primary.default',
        },
      },
    },
    {
      variant: 'outline',
      status: 'success',
      css: {
        root: {
          bg: 'primary.subtleHover',
          borderLeftWidth: 'medium',
          borderLeftStyle: 'solid',
          borderColor: 'primary.default',
          borderRadius: 'none',
          borderTopRightRadius: 'lg',
          borderBottomRightRadius: 'lg',
          color: 'primary.text',
        },
        icon: {
          color: 'primary.default',
        },
      },
    },
    {
      variant: 'outline',
      status: 'warning',
      css: {
        root: {
          bg: 'warning.subtle',
          borderLeftWidth: 'medium',
          borderLeftStyle: 'solid',
          borderColor: 'warning.default',
          borderRadius: 'none',
          borderTopRightRadius: 'lg',
          borderBottomRightRadius: 'lg',
          color: 'warning.text',
        },
        icon: {
          color: 'warning.default',
        },
      },
    },
    {
      variant: 'outline',
      status: 'danger',
      css: {
        root: {
          bg: 'error.subtleHover',
          borderLeftWidth: 'medium',
          borderLeftStyle: 'solid',
          borderColor: 'error.default',
          borderRadius: 'none',
          borderTopRightRadius: 'lg',
          borderBottomRightRadius: 'lg',
          color: 'error.text',
        },
        icon: {
          color: 'error.default',
        },
      },
    },
  ],
  defaultVariants: {
    variant: 'soft',
    status: 'info',
  },
});
