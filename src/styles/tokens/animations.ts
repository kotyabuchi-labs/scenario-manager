import { defineTokens } from '@pandacss/dev';

export const animations = defineTokens.animations({
  'skeleton-pulse': {
    value: 'skeleton-pulse 2s {easings.pulse} infinite',
  },
  spin: {
    value: 'spin 1s linear infinite',
  },
});
