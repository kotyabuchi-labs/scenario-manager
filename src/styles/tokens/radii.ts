import { defineTokens } from '@pandacss/dev';

export const radii = defineTokens.radii({
  badge: {
    role: { value: '0.4375rem' },
  },
  square: { value: '0rem' },
  'lg-plus': { value: '0.625rem' },
  'xl-plus': { value: '0.875rem' },
  '2xl-plus': { value: '1.125rem' },
  '3xl-minus': { value: '1.25rem' },
  '3xl-plus': { value: '1.75rem' },
});
