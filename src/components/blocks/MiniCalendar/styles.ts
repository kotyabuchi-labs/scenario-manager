import { css, cva } from '@/styled-system/css';

export const srOnly = css({ srOnly: true });

export const calendar_section = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
});

export const calendar_heading = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const calendar_header = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1',
  '& > h2': { flex: '1' },
});

export const calendar_table = css({
  width: 'full',
  tableLayout: 'fixed',
  textAlign: 'center',
});

export const calendar_weekday = css({
  pb: '1',
  fontSize: 'xs',
  fontWeight: 'medium',
  color: 'text.secondary',
});

export const calendar_day = cva({
  base: {
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    h: '9',
    fontSize: 'sm',
    lineHeight: 'none',
    fontVariantNumeric: 'tabular-nums',
    color: 'text.body',
  },
  variants: {
    isOutside: {
      true: { color: 'text.placeholder' },
    },
    hasSession: {
      true: { fontWeight: 'semibold' },
    },
    isToday: {
      true: {
        backgroundColor: 'primary.default',
        borderRadius: 'md',
        color: 'text.white',
        fontWeight: 'bold',
      },
    },
  },
});

export const calendar_dayLink = css({
  display: 'block',
  borderRadius: 'md',
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '-0.5' },
});

export const calendar_sessionDot = css({
  position: 'absolute',
  bottom: '1',
  boxSize: '1',
  borderRadius: 'full',
  bg: 'primary.default',
  '[aria-current="date"] &': { bg: 'primary.textOnPrimary' },
});

/** @internal Story だけで使う */
export const storyFrame = css({ maxW: 'sidePanelWidth', mx: 'auto' });
