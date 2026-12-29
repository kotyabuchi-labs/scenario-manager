import { defineSlotRecipe } from '@pandacss/dev';

import {
  controlSizes,
  fieldFocusStyles,
  fieldFontSize,
  fieldGroupFocusStyles,
  fieldSizes,
  fieldSurface,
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
    color: 'text.fieldHint',
  },
  _disabled: {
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
      ...fieldSurface,
      overflow: 'hidden',
      _focusVisibleWithin: { outline: 'focusRing' },
      '&:hover:not(:has(input:disabled))': { bg: 'bg.fieldHover' },
      '&:has(input:disabled)': { opacity: 'disabled' },
    },
    input: numberInputInputBase,
    stepperInput: {
      ...numberInputInputBase,
      ...fieldSurface,
      textAlign: 'center',
      fontVariantNumeric: 'tabular-nums',
      fontWeight: 'semibold',
      _focusVisible: { outline: 'focusRing' },
      _disabled: { opacity: 'disabled' },
    },
  },
  variants: {
    size: {
      xs: { wrapper: controlSizes.xs, stepperInput: controlSizes.xs },
      sm: { wrapper: controlSizes.sm, stepperInput: controlSizes.sm },
      md: { wrapper: controlSizes.md, stepperInput: controlSizes.md },
      lg: { wrapper: controlSizes.lg, stepperInput: controlSizes.lg },
      form: {
        wrapper: fieldSizes.form,
        stepperInput: fieldSizes.form,
      },
    },
    focusStyle: {
      ring: {
        wrapper: fieldGroupFocusStyles.ring,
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
