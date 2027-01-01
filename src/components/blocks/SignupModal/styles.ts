import { css, cva } from '@/styled-system/css';

export const steps = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: { base: '1.5', sm: '2.5' },
  listStyle: 'none',
});

export const step = css({
  display: 'flex',
  alignItems: 'center',
  gap: { base: '1.5', sm: '2' },
  whiteSpace: 'nowrap',
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.secondary',
  '&[aria-current="step"]': {
    fontWeight: 'bold',
    color: 'text.title',
  },
  '&:not(:last-child)': {
    _after: {
      content: '""',
      w: { base: '4', sm: '10' },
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

export const stepTitle = css({
  color: 'text.title',
  fontWeight: 'semibold',
  fontSize: 'sm-plus',
});

export const fieldHint = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const userNameStatus = cva({
  // 欄を離れたときに行が増えて「次へ」の位置がずれないよう、結果の高さを空けておく
  base: { display: 'flex', alignItems: 'center', gap: '1.5', minH: '5' },
  variants: {
    status: {
      checking: { color: 'text.secondary', fontSize: 'xs' },
      available: {
        color: 'text.success',
        fontSize: 'xs-plus',
        fontWeight: 'semibold',
      },
      taken: { color: 'text.error', fontSize: 'xs-plus' },
    },
  },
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

export const accountRow = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
});

export const accountRow_mark = css({ display: 'flex', flexShrink: '0' });

export const accountRow_name = css({
  flex: '1',
  minW: '0',
  overflowWrap: 'anywhere',
  fontSize: 'sm',
  color: 'text.body',
});
