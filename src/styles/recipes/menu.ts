import { defineSlotRecipe } from '@pandacss/dev';

/**
 * メニューレシピ - 画面設計準拠
 */
export const menu = defineSlotRecipe({
  className: 'menu',
  slots: [
    'root',
    'trigger',
    'positioner',
    'content',
    'item',
    'itemText',
    'itemIndicator',
    'itemGroup',
    'itemGroupLabel',
    'separator',
    'arrow',
    'arrowTip',
  ],
  base: {
    trigger: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '1',
      cursor: 'pointer',
      outline: 'none',
      _focusVisible: {
        outlineWidth: 'thin',
        outlineStyle: 'solid',
        outlineColor: 'primary.default',
        outlineOffset: '0.5',
        borderRadius: 'lg',
      },
    },
    positioner: {},
    content: {
      zIndex: 'dropdown',
      bg: 'bg.raised',
      borderRadius: 'xl',
      boxShadow: 'menu.default',
      display: 'flex',
      flexDirection: 'column',
      outline: 'none',
      overflow: 'hidden',
      p: '1',
      minWidth: '180px',
      _hidden: {
        display: 'none',
      },
      _open: {
        animation: 'fadeIn {durations.normal} {easings.standardOut}',
      },
      _closed: {
        animation: 'fadeOut {durations.fast} {easings.standardIn}',
      },
    },
    item: {
      alignItems: 'center',
      borderRadius: 'lg',
      cursor: 'pointer',
      display: 'flex',
      gap: '2',
      outline: 'none',
      px: '3',
      py: '2',
      fontSize: 'sm',
      color: 'text.body',
      transitionDuration: 'faster',
      transitionProperty: 'background, color',
      transitionTimingFunction: 'ease-out',
      _hover: {
        bg: 'bg.sunken',
      },
      _highlighted: {
        bg: 'bg.sunken',
      },
      _disabled: {
        color: 'text.placeholder',
        cursor: 'not-allowed',
        opacity: 'disabled',
      },
      '& :where(svg)': {
        width: '1em',
        height: '1em',
        flexShrink: 0,
      },
    },
    itemText: {
      flex: 1,
    },
    itemIndicator: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      ml: 'auto',
      color: 'primary.default',
      '& :where(svg)': {
        width: '0.875em',
        height: '0.875em',
      },
    },
    itemGroup: {
      display: 'flex',
      flexDirection: 'column',
    },
    itemGroupLabel: {
      px: '3',
      py: '1',
      fontSize: 'xs',
      fontWeight: 'semibold',
      color: 'text.secondary',
      textTransform: 'uppercase',
      letterSpacing: 'wider',
    },
    separator: {
      borderTopWidth: 'hairline',
      borderColor: 'border.subtle',
      my: '1',
    },
    arrow: {
      '--arrow-size': '{sizes.2}',
      '--arrow-background': 'token(colors.bg.raised)',
    },
    arrowTip: {
      borderTopWidth: 'hairline',
      borderLeftWidth: 'hairline',
      borderColor: 'border.subtle',
    },
  },
  variants: {
    size: {
      sm: {
        content: {
          p: '0.5',
          minWidth: '140px',
        },
        item: {
          px: '2',
          py: '1',
          fontSize: '13px',
          gap: '1',
        },
        itemGroupLabel: {
          px: '2',
          py: '0.5',
          fontSize: '11px',
        },
      },
      md: {
        content: {
          p: '1',
          minWidth: '180px',
        },
        item: {
          px: '3',
          py: '2',
          fontSize: 'sm',
          gap: '2',
        },
        itemGroupLabel: {
          px: '3',
          py: '1',
          fontSize: 'xs',
        },
      },
      lg: {
        content: {
          p: '2',
          minWidth: '220px',
        },
        item: {
          px: '4',
          py: '3',
          fontSize: 'sm',
          gap: '3',
        },
        itemGroupLabel: {
          px: '4',
          py: '2',
          fontSize: '13px',
        },
      },
    },
  },
  defaultVariants: {
    size: 'md',
  },
});
