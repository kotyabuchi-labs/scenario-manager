import { defineTokens } from '@pandacss/dev';

import { animations } from './animations';
import { borderWidths } from './borderWidths';
import { colors } from './colors';
import { durations } from './durations';
import { easings } from './easing';
import { fontSizes } from './fontSizes';
import { fonts } from './fonts';
import { letterSpacings } from './letterSpacings';
import { lineHeights } from './lineHeights';
import { radii } from './radii';
import { sizes } from './sizes';
import { spacing } from './spacing';
import { zIndex } from './zIndex';

export const tokens = defineTokens({
  animations,
  borderWidths,
  colors,
  durations,
  easings,
  fonts,
  fontSizes,
  letterSpacings,
  lineHeights,
  radii,
  sizes,
  spacing,
  zIndex,
});
