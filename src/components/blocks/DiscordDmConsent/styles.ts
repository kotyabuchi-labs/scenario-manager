import { css } from '@/styled-system/css';

export const explanation = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4.5',
});

export const intro = css({
  display: 'grid',
  gap: '1',
  fontSize: 'supporting',
  color: 'text.secondary',
});

export const question = css({
  fontSize: 'bodyCompact',
  fontWeight: 'semibold',
  color: 'text.title',
  outline: 'none',
});

export const noticeList = css({
  px: '3.5',
  py: '1',
  listStyle: 'none',
  rounded: '2xl-plus',
  bg: 'bg.sunken',
});

export const notice = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3.5',
  px: '1',
  py: '3',
  '& + &': {
    borderTopWidth: 'hairline',
    borderTopStyle: 'solid',
    borderTopColor: 'border.divider',
  },
});

export const noticeIcon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: '10',
  rounded: 'xl',
  bg: 'bg.muted',
  color: 'text.body',
});

export const noticeText = css({
  display: 'grid',
  gap: '0.5',
  fontSize: 'xs',
  color: 'text.body',
});

export const noticeTitle = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const note = css({
  display: 'flex',
  gap: '2',
  fontSize: 'supporting',
  lineHeight: 'supporting',
  color: 'text.body',
});

export const noteIcon = css({
  flexShrink: '0',
  mt: '1',
});

export const noteStrong = css({
  fontWeight: 'semibold',
});

export const answerButtons = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: '2',
  ms: 'auto',
});
