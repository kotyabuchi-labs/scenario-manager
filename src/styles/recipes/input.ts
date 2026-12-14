import { defineRecipe, defineSlotRecipe } from '@pandacss/dev';

import {
  controlSizes,
  fieldBorder,
  fieldFocusStyles,
  fieldFontSize,
  fieldGroupFocusStyles,
  fieldSizes,
} from '../control';

export type ControlSize = keyof typeof controlSizes;
export type FieldSize = keyof typeof fieldSizes;
export type FieldFocusStyle = keyof typeof fieldFocusStyles;

/** 単体と外枠付きの入力欄で共有するベーススタイル。 */
const sharedBase = {
  w: 'full',
  px: '3',
  ...fieldBorder,
  bg: 'bg.subtle',
  color: 'text.body',
  ...fieldFontSize,
  fontFamily: 'body',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  _hover: {
    bg: 'bg.muted',
  },
} as const;

/** 単一のテキスト入力欄。 */
export const input = defineRecipe({
  className: 'input',
  jsx: ['Input'],
  base: {
    ...sharedBase,
    outlineStyle: 'none',
    _focusVisible: {
      outline: 'focusRing',
    },
    _placeholder: {
      color: 'text.secondary',
    },
    _hover: {
      '&:where(:not(:read-only, [data-read-only], [aria-readonly=true], [data-invalid], [aria-invalid=true]))':
        {
          bg: 'bg.muted',
        },
    },
    _readOnly: { bg: 'bg.sunken' },
    _disabled: {
      opacity: 'disabled',
      cursor: 'not-allowed',
      bg: 'bg.disabled',
      _readOnly: { bg: 'bg.disabled' },
      _hover: {
        bg: 'bg.disabled',
      },
    },
  },
  variants: {
    focusStyle: fieldFocusStyles,
    size: fieldSizes,
  },
  defaultVariants: {
    size: 'md',
    focusStyle: 'ring',
  },
});

/** アイコンや補助要素と入力欄を一つの外枠に配置する。 */
export const inputGroup = defineSlotRecipe({
  className: 'inputGroup',
  slots: ['root', 'input', 'addon'],
  base: {
    root: {
      ...sharedBase,
      display: 'flex',
      alignItems: 'center',
      gap: '2',
      cursor: 'text',
      '&:has(input:focus-visible)': {
        outline: 'focusRing',
      },
      '&:has(input[readonly])': { bg: 'bg.sunken' },
      '&:has(input:disabled)': {
        opacity: 'disabled',
        cursor: 'not-allowed',
        bg: 'bg.disabled',
        _hover: {
          bg: 'bg.disabled',
        },
      },
    },
    input: {
      flex: '1',
      minWidth: '0',
      h: 'full',
      p: '0',
      border: 'none',
      bg: 'transparent',
      color: 'text.body',
      // preflight の font: inherit で外枠の文字サイズを継承する。
      fontFamily: 'body',
      outlineStyle: 'none',
      _placeholder: { color: 'text.secondary' },
      _disabled: { cursor: 'not-allowed' },
    },
    addon: {
      display: 'flex',
      alignItems: 'center',
      flexShrink: 0,
      color: 'text.secondary',
    },
  },
  variants: {
    size: {
      xs: { root: controlSizes.xs },
      sm: { root: controlSizes.sm },
      md: { root: controlSizes.md },
      lg: { root: controlSizes.lg },
      form: { root: fieldSizes.form },
    },
    focusStyle: {
      ring: { root: fieldGroupFocusStyles.ring },
      field: { root: fieldGroupFocusStyles.field },
    },
  },
  defaultVariants: { size: 'md', focusStyle: 'ring' },
});
