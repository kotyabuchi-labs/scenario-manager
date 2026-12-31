import { css } from '@/styled-system/css';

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

export const labeledSwitch_heading = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
});

export const labeledSwitch_label = css({
  fontSize: 'sm',
  fontWeight: 'bold',
  color: 'text.title',
});

export const labeledSwitch_description = css({
  fontSize: 'xs',
  color: 'text.secondary',
});
