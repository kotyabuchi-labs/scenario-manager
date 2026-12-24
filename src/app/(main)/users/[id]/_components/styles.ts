import { css } from '@/styled-system/css';

export const profile_body = css({
  display: 'grid',
  gap: '4',
  overflowWrap: 'anywhere',
  '@container two-pane-shell (min-width: 1072px)': {
    px: '3',
    py: '2',
  },
});

export const profile_identity = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '1',
  textAlign: 'center',
});

export const profile_name = css({
  mt: '1.5',
  fontSize: '2xl',
  fontWeight: 'bold',
  color: 'text.title',
  lineHeight: 'tight',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const profile_handle = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

export const profile_bio = css({
  color: 'text.body',
  fontSize: 'sm',
  lineHeight: 'relaxed',
  whiteSpace: 'pre-wrap',
});

export const profile_stats = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: '2',
});

export const profile_stat = css({
  display: 'flex',
  flexDirection: 'column-reverse',
  alignItems: 'center',
  gap: '0.5',
  bg: 'bg.card',
  borderRadius: '2xl',
  px: '1',
  py: '3',
  textAlign: 'center',
});

export const profile_statLabel = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const profile_statValue = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
  fontVariantNumeric: 'tabular-nums',
});

export const profile_systems = css({
  display: 'grid',
  gap: '1.5',
  px: '1',
  color: 'text.body',
  fontSize: 'xs-plus',
});

export const profile_systemList = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
});

export const profile_membership = css({
  px: '1',
  color: 'text.secondary',
  fontSize: 'xs',
});

export const detail_article = css({
  containerType: 'inline-size',
  containerName: 'user-detail-content',
  display: 'flex',
  flexDirection: 'column',
  gap: '8',
  minWidth: '0',
  '& > section': { scrollMarginTop: '20' },
});

export const detail_aside = css({
  position: 'sticky',
  top: '8',
  alignSelf: 'start',
  minWidth: '0',
  flexDirection: 'column',
});

export const loading_toc = css({
  alignSelf: 'flex-end',
});

export const section = css({
  display: 'grid',
  gap: '3',
  minWidth: '0',
});

export const section_heading = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2.5',
});

export const section_empty = css({
  color: 'text.secondary',
  fontSize: 'sm',
});

export const recruitments_grid = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '4',
  '@container user-detail-content (min-width: 512px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
});

export const reviews_list = css({
  display: 'grid',
  gap: '3',
});

export const history_section = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: '3',
  minWidth: '0',
});

export const history_body = css({
  gridColumn: '1 / -1',
});

export const history_limitNotice = css({
  gridColumn: '1 / -1',
  color: 'text.secondary',
  fontSize: 'sm',
});
