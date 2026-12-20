import { css } from '@/styled-system/css';

/**
 * DatePicker スタイル定義 - 画面設計準拠
 */

export const datePicker_root = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  w: 'full',
});

export const datePicker_input = css({
  w: 'full',
  minW: '0',
  pl: '3',
  py: '2',
  border: 'none',
  bg: 'transparent',
  color: 'text.body',
  // iPhone の Safari がフォーカス時に拡大しないよう、タッチ操作の端末だけ 16px（control.ts の fieldFontSize と同じ）
  fontSize: 'sm',
  '@media (pointer: coarse)': { fontSize: 'md' },
  fontFamily: 'body',
  outline: 'none',
  _placeholder: {
    color: 'text.secondary',
  },
  _disabled: {
    opacity: 'disabled',
    cursor: 'not-allowed',
  },
});

export const datePicker_trigger = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  p: '2',
  border: 'none',
  borderRadius: 'sm',
  bg: 'transparent',
  color: 'icon.muted',
  cursor: 'pointer',
  transitionProperty: 'colors',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  outline: 'none',
  _focusVisible: {
    color: 'border.focus',
  },
  _hover: {
    color: 'icon.default',
  },
});

export const datePicker_clearTrigger = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  px: '1',
  border: 'none',
  bg: 'transparent',
  color: 'icon.muted',
  cursor: 'pointer',
  transitionProperty: 'colors',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  _hover: {
    color: 'icon.default',
  },
});

export const datePicker_positioner = css({
  zIndex: 'dropdown',
});

export const datePicker_content = css({
  bg: 'bg.raised',
  borderRadius: 'xl',
  boxShadow: 'menu.default',
  p: '4',
  outline: 'none',
  _hidden: {
    display: 'none',
  },
});

export const datePicker_header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  mb: '2',
});

export const datePicker_navButton = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: '8',
  h: '8',
  border: 'none',
  bg: 'transparent',
  color: 'text.secondary',
  cursor: 'pointer',
  borderRadius: 'lg',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  _hover: {
    bg: 'bg.sunken',
  },
  _disabled: {
    opacity: 'muted',
    cursor: 'not-allowed',
  },
});

export const datePicker_viewTrigger = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1',
  px: '2',
  py: '1',
  border: 'none',
  bg: 'transparent',
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'semibold',
  cursor: 'pointer',
  borderRadius: 'lg',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  _hover: {
    bg: 'bg.sunken',
  },
});

export const datePicker_table = css({
  w: 'full',
  borderCollapse: 'separate',
  borderSpacing: '0.5',
});

export const datePicker_tableHeader = css({
  fontSize: 'xs',
  color: 'text.secondary',
  fontWeight: 'medium',
  textAlign: 'center',
  pb: '1',
  '&[data-holiday-type="sunday"]': {
    color: 'error.default',
  },
  '&[data-holiday-type="saturday"]': {
    color: 'info.default',
  },
});

export const datePicker_tableCell = css({
  textAlign: 'center',
  p: '0.5',
});

export const datePicker_day = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: '8',
  h: '8',
  border: 'none',
  bg: 'transparent',
  color: 'text.body',
  fontSize: 'sm',
  cursor: 'pointer',
  borderRadius: 'lg',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  position: 'relative',
  _hover: {
    bg: 'bg.muted',
  },
  _selected: {
    bg: 'primary.default',
    color: 'primary.textOnPrimary',
    fontWeight: 'semibold',
    // Panda はホバーを選択済みより後に出すので、選択済みの中でホバーを上書きする
    _hover: { bg: 'primary.default' },
  },
  _today: {
    fontWeight: 'bold',
    _before: {
      content: '""',
      position: 'absolute',
      bottom: '0.5',
      left: '[50%]',
      transform: '[translateX(-50%)]',
      w: '1',
      h: '1',
      borderRadius: 'full',
      bg: 'primary.default',
    },
  },
  '&[data-in-range]&:not([data-selected])': {
    bg: 'primary.subtle',
    color: 'primary.text',
    fontWeight: 'semibold',
  },
  '&[data-outside-range]': {
    color: 'text.secondary',
    opacity: 'disabled',
  },
  '&[data-holiday-type="sunday"]&:not([data-selected])&:not([data-in-range])': {
    color: 'error.default',
  },
  '&[data-holiday-type="saturday"]&:not([data-selected])&:not([data-in-range])':
    {
      color: 'info.default',
    },
  _disabled: {
    opacity: 'muted',
    cursor: 'not-allowed',
    _hover: {
      bg: 'transparent',
    },
  },
});

export const datePicker_monthYearCell = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  px: '4',
  py: '2',
  border: 'none',
  bg: 'transparent',
  color: 'text.body',
  fontSize: 'sm',
  cursor: 'pointer',
  borderRadius: 'lg',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  transitionTimingFunction: 'ease-out',
  _hover: {
    bg: 'bg.muted',
  },
  _selected: {
    bg: 'primary.default',
    color: 'primary.textOnPrimary',
    fontWeight: 'semibold',
    // Panda はホバーを選択済みより後に出すので、選択済みの中でホバーを上書きする
    _hover: { bg: 'primary.default' },
  },
  _disabled: {
    opacity: 'muted',
    cursor: 'not-allowed',
  },
});
