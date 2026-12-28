import { css, cva, cx } from '@/styled-system/css';

import type { RecipeVariantProps } from '@/styled-system/css';

export const stack = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
});

export const sheetActions = css({
  display: 'flex',
  justifyContent: 'flex-end',
});

export const keyword = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

export const fieldset = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  minW: '0',
  border: 'none',
});

export const legend = css({
  px: '1',
  pb: '2',
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const checkOption = cva({
  base: {
    minH: '11',
    px: '3',
    py: '2',
    borderRadius: 'xl',
    '& [data-part=label]': { flex: '1', minW: '0' },
  },
  variants: {
    surface: {
      card: { bg: 'bg.card' },
      subtle: { bg: 'bg.subtle' },
    },
  },
});

export type OptionSurface = NonNullable<
  NonNullable<RecipeVariantProps<typeof checkOption>>['surface']
>;

export const phaseLabel = css({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  columnGap: '2',
});

export const systems = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2',
});

export const dateRow = css({
  display: 'grid',
  gridTemplateColumns: '[minmax(0, 1fr) auto]',
  alignItems: 'center',
  gap: '2',
});

export const dateLabel = css({
  pr: '1',
  color: 'text.secondary',
  fontSize: 'sm',
});

export const hint = css({
  color: 'text.secondary',
  fontSize: 'xs',
});

export const dateHint = cx(hint, css({ px: '1' }));

export const fieldError = css({
  px: '1',
  color: 'text.error',
  fontSize: 'xs',
});

export const srOnly = css({ srOnly: true });
