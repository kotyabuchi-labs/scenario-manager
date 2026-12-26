import { css, cva } from '@/styled-system/css';

export const inviteCard = css({
  display: 'flex',
  flexDirection: 'column',
  p: '4',
  borderRadius: '2xl',
  bg: 'bg.card',
});

export const inviteCard_title = css({
  mb: '3',
  fontSize: 'bodyCompact',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const inviteCard_actions = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

// 読み上げの領域は空でも置いたままにするので、間隔は文があるときだけ空ける
export const inviteCard_result = cva({
  base: {
    fontSize: 'sm',
    fontWeight: 'semibold',
    textAlign: 'center',
    color: 'primary.default',
    '&:not(:empty)': { mt: '2' },
  },
  variants: { isError: { true: { color: 'error.default' } } },
});

export const inviteCard_url = css({
  mt: '2',
  fontSize: 'sm',
  color: 'text.body',
  overflowWrap: 'anywhere',
  userSelect: 'all',
});
