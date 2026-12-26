import { defineSlotRecipe } from '@pandacss/dev';

import {
  controlSizes,
  fieldBorder,
  fieldFocusStyles,
  fieldFontSize,
  fieldGroupFocusStyles,
  fieldSizes,
} from '../control';

const numberInputInputBase = {
  flex: '1',
  minWidth: '0',
  px: '3',
  py: '2',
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
} as const;

/** 縦型と左右ステッパーの数値入力欄。 */
export const numberInput = defineSlotRecipe({
  className: 'numberInput',
  slots: ['wrapper', 'input', 'stepperInput'],
  base: {
    wrapper: {
      display: 'flex',
      alignItems: 'stretch',
      ...fieldBorder,
      bg: 'white',
      overflow: 'hidden',
      _focusVisibleWithin: { outline: 'focusRing' },
    },
    input: numberInputInputBase,
    stepperInput: {
      ...numberInputInputBase,
      ...fieldBorder,
      bg: 'bg.sunken',
      textAlign: 'center',
      fontVariantNumeric: 'tabular-nums',
      fontWeight: 'semibold',
      _focusVisible: { outline: 'focusRing' },
    },
  },
  variants: {
    size: {
      xs: { wrapper: controlSizes.xs, stepperInput: controlSizes.xs },
      sm: { wrapper: controlSizes.sm, stepperInput: controlSizes.sm },
      md: { wrapper: controlSizes.md, stepperInput: controlSizes.md },
      lg: { wrapper: controlSizes.lg, stepperInput: controlSizes.lg },
      form: {
        wrapper: {
          ...fieldSizes.form,
          '&:hover:not(:has(:focus-visible))': { bg: 'bg.muted' },
        },
        stepperInput: fieldSizes.form,
      },
    },
    focusStyle: {
      ring: {
        wrapper: { boxShadow: 'md', ...fieldGroupFocusStyles.ring },
        stepperInput: fieldFocusStyles.ring,
      },
      field: {
        wrapper: fieldGroupFocusStyles.field,
        stepperInput: fieldFocusStyles.field,
      },
    },
  },
  defaultVariants: { size: 'md', focusStyle: 'ring' },
});
