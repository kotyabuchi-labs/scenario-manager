import { css, cva } from '@/styled-system/css';

export const labeledSwitch_row = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '4',
});

export const labeledSwitch_text = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  cursor: 'pointer',
  _disabled: { cursor: 'not-allowed' },
});

export const labeledSwitch_label = cva({
  base: { color: 'text.title' },
  variants: {
    appearance: {
      default: { fontSize: 'sm', fontWeight: 'bold' },
      setting: { fontSize: 'bodyCompact', fontWeight: 'medium' },
    },
  },
});

export const labeledSwitch_description = cva({
  base: { color: 'text.secondary' },
  variants: {
    appearance: {
      default: { fontSize: 'xs' },
      setting: { fontSize: 'supporting', lineHeight: 'supporting' },
    },
  },
});
