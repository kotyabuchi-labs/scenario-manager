import { css, cx } from '@/styled-system/css';
import { underlineLabel } from '@/styles/interaction';

const surface = {
  bg: 'bg.card',
  borderRadius: '3xl',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
} as const;

export const about_panel = css({
  flex: '1',
  px: { base: '4', md: '6', lg: '8' },
  py: { base: '8', lg: '12' },
  lg: {
    bg: 'bg.panel',
    borderRadius: '3xl-plus',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderColor: 'border.panel',
  },
});

export const about_frame = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '10',
  maxW: '4xl',
  mx: 'auto',
});

export const about_article = css({
  display: 'flex',
  flexDirection: 'column',
  flex: '1',
  minW: '0',
  gap: { base: '8', lg: '9' },
  color: 'text.body',
});

export const about_header = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
});

export const about_logo = css({
  display: 'grid',
  placeItems: 'center',
  boxSize: '14',
  borderRadius: '2xl-plus',
  bg: 'bg.selectedStrong',
  color: 'text.white',
  '& svg': { boxSize: '7' },
});

export const about_title = css({
  fontSize: { base: '2xl', md: '3xl' },
  fontWeight: 'bold',
  color: 'text.title',
});

export const about_intro = css({
  fontSize: { base: 'md', md: 'lg' },
  lineHeight: 'relaxed',
});

export const about_section = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3.5',
  scrollMarginTop: '6',
});

export const about_sectionTitle = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const about_featureList = css({
  display: 'grid',
  gridTemplateColumns: {
    base: 'minmax(0, 1fr)',
    md: 'repeat(2, minmax(0, 1fr))',
  },
  gap: '3',
  listStyle: 'none',
  m: '0',
  p: '0',
});

export const featureCard_link = cx(
  'group',
  css({
    ...surface,
    display: 'flex',
    alignItems: 'flex-start',
    gap: '3.5',
    h: 'full',
    px: { base: '4', md: '5' },
    py: '4.5',
    textDecoration: 'none',
    _hover: { bg: 'bg.cardHover', borderColor: 'border.default' },
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  }),
);

export const featureCard_icon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  boxSize: '10',
  borderRadius: 'xl-plus',
  bg: 'bg.subtle',
  color: 'text.body',
  '& svg': { boxSize: '5' },
});

export const featureCard_copy = css({
  display: 'flex',
  flexDirection: 'column',
  minW: '0',
  gap: '1',
});

export const featureCard_title = cx(
  underlineLabel,
  css({
    fontSize: 'md',
    fontWeight: 'semibold',
    color: 'text.title',
  }),
);

export const featureCard_text = css({
  fontSize: 'sm',
  lineHeight: 'relaxed',
  color: 'text.body',
});

export const about_contact = css({
  ...surface,
  display: 'flex',
  flexDirection: { base: 'column', md: 'row' },
  alignItems: { base: 'flex-start', md: 'center' },
  gap: '4.5',
  px: { base: '4', md: '6' },
  py: '5.5',
  fontSize: 'md',
  lineHeight: 'relaxed',
  '& p': { flex: '1' },
  '& a': { flexShrink: '0' },
});

export const about_copyright = css({
  ...surface,
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  px: { base: '4', md: '6' },
  py: '5.5',
  fontSize: 'md',
});

export const about_rightsNote = css({
  color: 'text.secondary',
  fontSize: 'sm',
  lineHeight: 'relaxed',
});

export const about_toc = css({
  display: { base: 'none', lg: 'block' },
  position: 'sticky',
  top: '6',
  w: '50',
  flexShrink: '0',
});
