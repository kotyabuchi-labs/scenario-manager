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

export const follow_button = css({ mt: '1.5', w: 'full' });

export const follow_counts = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '2',
});

export const follow_count = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '0.5',
  bg: 'bg.card',
  borderRadius: '2xl',
  px: '1',
  py: '3',
  cursor: 'pointer',
  _hover: { bg: 'bg.cardHover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const follow_countValue = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
  fontVariantNumeric: 'tabular-nums',
});

export const follow_countLabel = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const follow_list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
});

export const follow_person = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  px: '3',
  py: '2.5',
  borderRadius: '2xl',
  bg: 'bg.subtle',
});

export const follow_personText = css({
  display: 'grid',
  flex: '1',
  minWidth: '0',
  gap: '0.5',
  overflowWrap: 'anywhere',
});

export const follow_personName = css({
  justifySelf: 'start',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
  borderRadius: 'sm',
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const follow_personHandle = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const follow_removedNotice = css({ srOnly: true });

export const follow_removeItem = css({ color: 'text.error' });

export const follow_notice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3.5',
  px: '3',
  py: '7',
  color: 'text.body',
  textAlign: 'center',
});

export const follow_errorIcon = css({
  color: 'text.error',
  fontSize: '2xl',
});

export const profile_settingsLinks = css({ display: 'grid', gap: '2' });

export const profile_appSettingsLink = css({ lg: { display: 'none' } });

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

export const history_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
  minW: '0',
});

export const history_body = css({
  gridColumn: '1 / -1',
});
