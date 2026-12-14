import { css, cx } from '@/styled-system/css';

const frame = {
  mx: 'auto',
  maxW: '[calc(var(--sizes-96) * 5)]',
} as const;

export const page = css({
  minH: 'dvh',
  bg: 'bg.page',
  color: 'text.body',
});

export const sectionFrame = css({
  ...frame,
  px: { base: '4', md: '6', lg: '12', '2xl': '24' },
});

const panelSurface = {
  bg: 'bg.panel',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.panel',
} as const;

const focusRing = {
  outline: 'focusRing',
  outlineOffset: '0.5',
} as const;

const textLink = {
  textDecorationLine: 'underline',
  textDecorationColor: 'transparent',
  textUnderlineOffset: 'var(--spacing-1)',
  transitionProperty: 'colors',
  transitionDuration: 'fast',
  _hover: { textDecorationColor: 'border.underline' },
  _focusVisible: focusRing,
} as const;

export const auth_icon = css({ display: 'inline-flex' });

export const header_frame = css({
  ...frame,
  position: 'sticky',
  top: '0',
  zIndex: 'sticky',
  px: { base: '4', lg: '8', '2xl': '12' },
  pt: { base: '3', lg: '5' },
});

export const header_bar = css({
  ...panelSurface,
  display: 'flex',
  alignItems: 'center',
  gap: { base: '2', md: '3', lg: '5', '2xl': '7' },
  minH: { base: '14', lg: '18' },
  px: { base: '2', lg: '3' },
  pl: { lg: '4' },
  borderRadius: '3xl',
  bg: 'overlay.light',
  shadow: 'header.default',
  backdropFilter: 'auto',
  backdropBlur: 'lg',
});

export const header_brand = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: { base: '2', lg: '3' },
  minW: '0',
  color: 'text.title',
  fontSize: { base: 'sm', lg: 'lg' },
  fontWeight: 'bold',
  lineHeight: 'tight',
  _focusVisible: focusRing,
});

export const header_logo = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: { base: '9', lg: '11' },
  borderRadius: 'control.md',
  bg: 'bg.selectedStrong',
  color: 'text.white',
  fontSize: { base: 'lg', lg: 'xl' },
});

export const header_navigation = css({
  display: { base: 'none', md: 'flex' },
  alignItems: 'center',
  flexWrap: 'wrap',
  columnGap: { base: '1', lg: '1.5' },
});

export const header_link = css({
  ...textLink,
  display: 'inline-flex',
  alignItems: 'center',
  minH: 'control.md',
  px: { base: '1', lg: '2.5', xl: '3.5' },
  fontSize: { base: 'xs', lg: 'sm', xl: 'md' },
  fontWeight: 'medium',
  whiteSpace: 'nowrap',
});

export const header_action = css({ flexShrink: '0', ml: 'auto' });

const sectionStack = {
  display: 'flex',
  flexDirection: 'column',
  gap: { base: '4', lg: '7' },
} as const;

export const section_heading = css({
  display: 'flex',
  flexDirection: { base: 'column', md: 'row' },
  alignItems: { md: 'baseline' },
  flexWrap: 'wrap',
  columnGap: '5',
  rowGap: '2',
});

export const section_title = css({
  color: 'text.title',
  fontSize: { base: '2xl', lg: '4xl' },
  fontWeight: 'bold',
  lineHeight: 'tight',
  letterSpacing: 'slightlyTight',
});

export const section_description = css({
  color: 'text.body',
  fontSize: { base: 'sm', lg: 'md' },
});

export const features_section = cx(
  sectionFrame,
  css({
    ...sectionStack,
    py: { base: '8', lg: '14' },
    scrollMarginTop: '24',
  }),
);

export const features_panel = css({
  ...panelSurface,
  display: 'grid',
  gridTemplateColumns: {
    base: 'minmax(0, 1fr)',
    md: 'minmax(0, 2fr) minmax(0, 3fr)',
    xl: 'minmax(0, var(--sizes-105)) minmax(0, 1fr)',
  },
  gap: { base: '3', lg: '5' },
  p: { base: '3', lg: '5' },
  borderRadius: '4xl',
});

export const features_group = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  minW: '0',
  m: '0',
  p: '0',
  borderStyle: 'none',
});

export const features_button = css({
  width: 'full',
  minW: '0',
  minH: 'control.md',
  height: 'auto',
  p: { base: '3', lg: '5' },
  gap: { base: '3', lg: '4' },
  justifyContent: 'flex-start',
  alignItems: 'flex-start',
  borderRadius: '3xl',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'transparent',
  textAlign: 'left',
  whiteSpace: 'normal',
  _focusVisible: focusRing,
  '&[aria-pressed="true"]': {
    bg: 'bg.raised',
    borderColor: 'border.strong',
  },
});

export const features_icon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: { base: '9', lg: '11' },
  borderRadius: 'control.md',
  color: 'text.body',
  bg: 'bg.subtle',
  '& svg': { boxSize: '5' },
  '[aria-pressed="true"] &': {
    bg: 'bg.selectedStrong',
    color: 'text.white',
  },
});

export const features_buttonCopy = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
  minW: '0',
});

export const features_buttonTitle = css({
  fontSize: { base: 'md', lg: 'lg' },
  fontWeight: 'bold',
  color: 'text.title',
});

export const features_description = css({
  fontSize: 'sm',
  fontWeight: 'normal',
  color: 'text.body',
  lineHeight: 'relaxed',
});

export const features_preview = css({
  display: 'flex',
  flexDirection: 'column',
  gap: { base: '3', lg: '4.5' },
  minW: '0',
  p: { base: '4', lg: '7' },
  borderRadius: '3xl-plus',
  bg: 'bg.card',
});

export const features_label = css({
  fontSize: 'xs',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const features_previewTitle = css({
  fontSize: { base: 'lg', lg: '2xl' },
  fontWeight: 'semibold',
  lineHeight: 'snug',
  color: 'text.title',
});

export const features_items = css({
  display: 'grid',
  gridTemplateColumns: {
    base: 'minmax(0, 1fr)',
    lg: 'repeat(2, minmax(0, 1fr))',
  },
  gap: '3.5',
});

export const features_item = css({
  display: 'flex',
  alignItems: 'center',
  gap: { base: '3', lg: '3.5' },
  px: { base: '3', lg: '4' },
  py: '3.5',
  borderRadius: '2xl-plus',
  bg: 'bg.sunken',
});

export const features_itemCopy = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  minW: '0',
  fontSize: 'sm',
  color: 'text.title',
});

export const features_meta = css({
  fontSize: 'xs',
  color: 'text.body',
});

const tint = {
  blue: css({ bg: 'info.subtle' }),
  blueDeep: css({ bg: 'info.subtleStrong' }),
  sand: css({ bg: 'warning.subtleStrong' }),
  pink: css({ bg: 'invitation.subtle' }),
  green: css({ bg: 'primary.subtle' }),
  purple: css({ bg: 'purple.subtle' }),
  neutral: css({ bg: 'bg.muted' }),
  yellow: css({ bg: 'warning.subtle' }),
};

const featureBadge = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: { base: '11', lg: '14' },
  borderRadius: 'control.md',
  fontSize: 'xs',
  fontWeight: 'bold',
  color: 'text.body',
});

export const features_badge = {
  blue: cx(featureBadge, tint.blue),
  sand: cx(featureBadge, tint.sand),
  pink: cx(featureBadge, tint.pink),
  green: cx(featureBadge, tint.green),
  purple: cx(featureBadge, tint.purple),
  neutral: cx(featureBadge, tint.neutral),
  yellow: cx(featureBadge, tint.yellow),
};

export const steps_section = cx(
  sectionFrame,
  css({
    ...sectionStack,
    pt: { base: '6', lg: '10' },
    pb: { base: '8', lg: '14' },
  }),
);

export const steps_list = css({
  display: 'grid',
  gridTemplateColumns: {
    base: 'minmax(0, 1fr)',
    md: 'repeat(3, minmax(0, 1fr))',
  },
  gap: { base: '3', lg: '5' },
});

export const steps_panel = css({
  ...panelSurface,
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
  p: { base: '4', lg: '7' },
  borderRadius: '3xl-plus',
});

export const steps_number = css({
  display: 'grid',
  placeItems: 'center',
  boxSize: '10',
  borderRadius: 'full',
  bg: 'bg.selectedStrong',
  color: 'text.white',
  fontWeight: 'bold',
});

export const steps_title = css({
  fontSize: { base: 'lg', lg: 'xl' },
  color: 'text.title',
  fontWeight: 'bold',
});

export const steps_description = css({
  fontSize: { base: 'sm', lg: 'md' },
  color: 'text.body',
  lineHeight: 'loose',
});

export const systems_section = cx(
  sectionFrame,
  css({
    ...sectionStack,
    gap: '5',
    pt: '4',
    pb: { base: '8', lg: '14' },
  }),
);

export const systems_title = css({
  fontSize: { base: '2xl', lg: '2xl-plus' },
  color: 'text.title',
  fontWeight: 'bold',
  lineHeight: 'tight',
});

export const systems_list = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2.5',
});

export const systems_item = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2.5',
  minH: '12',
  px: { base: '3', lg: '4.5' },
  borderRadius: '2xl',
  bg: 'bg.card',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
});

const swatch = css({
  flexShrink: '0',
  boxSize: '3',
  borderRadius: 'sm',
});

export const systems_swatch = {
  blue: cx(swatch, tint.blue),
  blueDeep: cx(swatch, tint.blueDeep),
  sand: cx(swatch, tint.sand),
  pink: cx(swatch, tint.pink),
  green: cx(swatch, tint.green),
  purple: cx(swatch, tint.purple),
};

export const cta_section = cx(
  sectionFrame,
  css({ pt: { base: '2', lg: '6' }, pb: { base: '8', lg: 'var(--sizes-18)' } }),
);

export const cta_panel = css({
  display: 'flex',
  flexDirection: { base: 'column', md: 'row' },
  alignItems: { base: 'flex-start', md: 'center' },
  gap: { base: '5', lg: '10' },
  py: { base: '6', lg: '14' },
  px: { base: '5', lg: '16' },
  borderRadius: '4xl',
  bg: 'bg.selectedStrong',
  color: 'text.white',
  '& :is(a, button):focus-visible': {
    ...focusRing,
    outlineColor: 'text.white',
  },
});

export const cta_copy = css({
  display: 'flex',
  flexDirection: 'column',
  flex: '1',
  gap: '3',
});

export const cta_title = css({
  fontSize: { base: '2xl', lg: '4xl' },
  fontWeight: 'bold',
  lineHeight: 'tight',
  letterSpacing: 'slightlyTight',
});

export const cta_description = css({
  fontSize: { base: 'sm', lg: 'md' },
  lineHeight: 'relaxed',
});

export const footer_container = cx(
  sectionFrame,
  css({
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: { base: '4', lg: '6' },
    rowGap: '2',
    pb: { base: '6', lg: '12' },
    fontSize: 'sm',
  }),
);

export const footer_name = css({ color: 'text.title', fontWeight: 'bold' });

export const footer_navigation = css({
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: { base: '4', lg: '6' },
});

export const footer_link = css({
  ...textLink,
  display: 'inline-flex',
  alignItems: 'center',
  minH: '9',
});

export const footer_note = css({
  ml: { xl: 'auto' },
  color: 'text.secondary',
});
