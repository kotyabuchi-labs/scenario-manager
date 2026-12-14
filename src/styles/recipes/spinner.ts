import { defineRecipe } from '@pandacss/dev';

export const spinner = defineRecipe({
  className: 'spinner',
  base: {
    width: 'var(--size)',
    height: 'var(--size)',
    animation: 'spin',
    animationDuration: 'loading',
  },
  defaultVariants: {
    size: 'md',
  },
  variants: {
    size: {
      xs: {
        '--size': '{sizes.3}',
        '--border-width': '{borderWidths.hairline}',
      },
      sm: {
        '--size': '{sizes.4}',
        '--border-width': '{borderWidths.thin}',
      },
      md: {
        '--size': '{sizes.6}',
        '--border-width': '{borderWidths.thin}',
      },
      lg: {
        '--size': '{sizes.8}',
        '--border-width': '{borderWidths.medium}',
      },
      xl: {
        '--size': '{sizes.12}',
        '--border-width': '{borderWidths.thick}',
      },
    },
  },
});
