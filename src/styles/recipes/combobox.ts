import { comboboxAnatomy } from '@ark-ui/react/combobox';
import { defineSlotRecipe } from '@pandacss/dev';

import {
  controlSizes,
  fieldBorder,
  fieldFocus,
  fieldFontSize,
  fieldGroupInvalid,
  fieldSurface,
} from '../control';

/**
 * Combobox スロットレシピ - 画面設計準拠
 */
export const combobox = defineSlotRecipe({
  className: 'combobox',
  slots: comboboxAnatomy.keys(),
  base: {
    root: {
      display: 'flex',
      flexDirection: 'column',
      gap: '1',
      w: 'full',
    },
    control: {
      display: 'flex',
      alignItems: 'center',
      gap: '0.5',
      ...fieldBorder,
      overflow: 'hidden',
      transition: 'all {durations.fast} {easings.standardOut}',
      _focusVisibleWithin: { outline: 'focusRing' },
    },
    input: {
      w: 'full',
      px: '3',
      py: '2',
      border: 'none',
      bg: 'transparent',
      color: 'text.body',
      ...fieldFontSize,
      fontFamily: 'body',
      outline: 'none',
      _placeholder: {
        color: 'text.secondary',
      },
      _disabled: {
        opacity: 'disabled',
        cursor: 'not-allowed',
      },
    },
    trigger: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      px: '2',
      border: 'none',
      bg: 'transparent',
      color: 'icon.muted',
      cursor: 'pointer',
      transition: 'color {durations.fast} {easings.standardOut}',
      _hover: {
        color: 'icon.default',
      },
    },
    clearTrigger: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      px: '1',
      border: 'none',
      bg: 'transparent',
      color: 'icon.muted',
      cursor: 'pointer',
      transition: 'color {durations.fast} {easings.standardOut}',
      _hover: {
        color: 'icon.default',
      },
      _hidden: {
        display: 'none',
      },
    },
    positioner: {},
    content: {
      zIndex: 'dropdown',
      bg: 'bg.raised',
      borderRadius: 'lg',
      boxShadow: 'menu.default',
      py: '1',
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
      justifyContent: 'space-between',
      px: '3',
      py: '2',
      fontSize: 'sm',
      color: 'text.body',
      cursor: 'pointer',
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
    },
    itemIndicator: {
      color: 'primary.default',
    },
    itemGroup: {
      py: '1',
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
  },
  variants: {
    size: {
      xs: { control: controlSizes.xs },
      sm: { control: controlSizes.sm },
      md: { control: controlSizes.md },
      lg: { control: controlSizes.lg },
    },
    variant: {
      form: {
        control: {
          bg: 'bg.subtle',
          _hover: {
            '&:where(:not([data-disabled]))': { bg: 'bg.muted' },
          },
          _disabled: { bg: 'bg.disabled' },
        },
      },
      minimal: {
        control: {
          bg: 'white',
          _hover: {
            '&:where(:not([data-disabled]))': { bg: 'bg.sunken' },
          },
          _disabled: { bg: 'bg.disabled' },
        },
      },
    },
    focusStyle: {
      ring: { control: fieldGroupInvalid },
      field: {
        control: {
          ...fieldSurface,
          ...fieldGroupInvalid,
          _hover: {
            '&:where(:not([data-disabled]))': { bg: 'bg.muted' },
          },
          _focusVisibleWithin: fieldFocus,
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
