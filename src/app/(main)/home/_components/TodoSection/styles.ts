import { css } from '@/styled-system/css';

export const grid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '3.5',
  '@container home-main-column (min-width: 560px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  '@container home-main-column (min-width: 760px)': {
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  },
});

export const card = css({
  gap: '2',
});

export const card_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const card_kind = css({
  flexGrow: '1',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
});

const cardIcon = {
  display: 'grid',
  placeItems: 'center',
  boxSize: '8',
  borderRadius: 'full',
  flexShrink: '0',
} as const;

export const card_iconApplication = css({
  ...cardIcon,
  bg: 'invitation.subtle',
  color: 'invitation.text',
});

export const card_iconAvailability = css({
  ...cardIcon,
  bg: 'primary.subtle',
  color: 'text.success',
});

export const card_sessionName = css({
  fontSize: 'sm',
  fontWeight: 'bold',
  color: 'text.title',
  lineHeight: 'tight',
  overflowWrap: 'anywhere',
});

export const card_sessionLink = css({
  textDecoration: 'underline',
  textDecorationColor: 'transparent',
  textUnderlineOffset: '2px',
  transitionProperty: 'colors',
  transitionDuration: 'fast',
  _hover: { textDecorationColor: 'border.underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const card_action = css({
  alignSelf: 'start',
  mt: 'auto',
});

export const description = css({
  fontSize: 'sm',
  color: 'text.secondary',
});
