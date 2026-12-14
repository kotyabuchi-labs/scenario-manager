import { css, cva } from '@/styled-system/css';

export const steps = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  listStyle: 'none',
});

export const step = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.secondary',
  '&[aria-current="step"]': {
    fontWeight: 'bold',
    color: 'text.title',
  },
  _first: {
    _after: {
      content: '""',
      w: { base: '5', sm: '10' },
      h: '0.5',
      rounded: 'full',
      bg: 'border.default',
    },
  },
});

export const stepCircle = cva({
  base: {
    display: 'grid',
    placeItems: 'center',
    flexShrink: '0',
    boxSize: '[calc(token(sizes.6) + token(sizes.0.5))]',
    rounded: 'full',
    borderWidth: 'thin',
    borderStyle: 'solid',
    borderColor: 'border.default',
    fontSize: 'xs-plus',
    fontWeight: 'bold',
  },
  variants: {
    filled: {
      true: {
        bg: 'bg.selectedStrong',
        borderColor: 'bg.selectedStrong',
        color: 'text.white',
      },
    },
  },
});

export const visuallyHidden = css({ srOnly: true });

export const stepForm = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4.5',
});

export const intro = css({
  fontSize: 'sm-plus',
  color: 'text.body',
});

export const optionalIntro = css({
  display: 'grid',
  gap: '0.5',
  color: 'text.secondary',
  fontSize: 'xs-plus',
});

export const optionalTitle = css({
  color: 'text.title',
  fontWeight: 'semibold',
  fontSize: 'sm-plus',
});

export const fieldHint = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const usernameStatusAvailable = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
  color: 'text.success',
  fontSize: 'xs-plus',
  fontWeight: 'semibold',
});

export const errorText = css({
  color: 'text.error',
  fontSize: 'xs-plus',
});

export const charCounter = css({
  alignSelf: 'flex-end',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const footerButtons = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '2',
  w: 'full',
});

export const footerActions = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: '2',
  ms: 'auto',
});

export const completion = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2.5',
  p: '1',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.body',
});

export const completionIcon = css({
  display: 'grid',
  placeItems: 'center',
  boxSize: '16',
  rounded: 'full',
  bg: 'primary.subtle',
  color: 'text.success',
});

export const completionTitle = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});
