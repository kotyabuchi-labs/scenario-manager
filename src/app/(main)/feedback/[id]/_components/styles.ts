import { browseDetailSectionTitle } from '@/components/blocks/BrowsePanel';
import { css, cva, cx } from '@/styled-system/css';

export const detail_intro = css({ display: 'grid', gap: '4', minW: '0' });

export const detail_back = css({
  '@container two-pane-shell (min-width: 1072px)': { display: 'none' },
});

export const detail_body = css({
  display: 'grid',
  gap: '6',
  minW: '0',
  color: 'text.body',
});

export const detail_description = css({
  display: 'grid',
  gap: '2.5',
  lineHeight: 'relaxed',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const feedbackScreenshot_link = css({
  display: 'block',
  w: 'full',
  borderRadius: 'control.sm',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

// 読み込み前から高さを確保し、読み込み後に下の内容が押し下げられないようにする
export const feedbackScreenshot_image = css({
  display: 'block',
  w: 'full',
  aspectRatio: 'wide',
  objectFit: 'contain',
  bg: 'bg.subtle',
  borderRadius: 'control.sm',
  shadow: 'card.default',
});

export const feedbackScreenshot_error = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  color: 'text.secondary',
  fontSize: 'sm',
  '& > svg': { flexShrink: '0' },
});

export const detailLoadError = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  ps: '3.5',
  pe: '2',
  py: '2',
  borderRadius: 'xl-plus',
  bg: 'bg.sunken',
  color: 'text.body',
  fontSize: 'sm',
});

export const detailLoadError_icon = css({
  flexShrink: '0',
  color: 'error.text',
});

export const detailLoadError_message = css({
  flex: '1',
  minW: '0',
  lineHeight: 'normal',
});

export const detail_aside = css({
  display: 'grid',
  gap: '4',
  minW: '0',
});

export const detailHeader = css({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  alignItems: 'start',
  gap: { base: '3', sm: '5' },
});

export const detailHeader_copy = css({ display: 'grid', gap: '2.5' });

export const detailHeader_badges = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const detailHeader_category = css({
  bg: 'bg.tint',
  color: 'text.body',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1.5',
  px: '2.5',
  py: '1',
  borderRadius: 'lg-plus',
  fontSize: 'xs',
  fontWeight: 'semibold',
});

export const detailHeader_metadata = css({
  display: 'flex',
  alignItems: 'baseline',
  flexWrap: 'wrap',
  columnGap: '2.5',
  rowGap: '1',
  color: 'text.secondary',
  fontSize: 'sm',
  overflowWrap: 'anywhere',
  '& > span + span::before': { content: '"・"', mr: '1.5' },
});

export const mergedFeedbacks = css({
  borderBlockWidth: 'hairline',
  borderBlockStyle: 'solid',
  borderBlockColor: 'border.subtle',
  py: '3',
  fontSize: 'sm',
  overflowWrap: 'anywhere',
});

export const mergedFeedbacks_heading = cx(
  browseDetailSectionTitle,
  css({
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '2',
    mb: '2',
  }),
);

export const mergedFeedbacks_list = css({
  display: 'grid',
  gap: '1',
  ps: '6',
  listStyle: 'disc',
});

export const mergedFeedbacks_link = css({
  textDecoration: 'underline',
  textUnderlineOffset: '0.5',
  _hover: { color: 'primary.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

// === AdminSection ===

export const adminSection_header = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
  color: 'text.body',
});

export const adminSection_title = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const adminSection_visibility = css({
  ms: 'auto',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const adminSection_form = css({
  display: 'grid',
  gap: '4',
  mt: '4',
});

export const adminSection_actions = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2',
});

export const adminSection_result = cva({
  base: { fontSize: 'sm', fontWeight: 'semibold', color: 'primary.default' },
  variants: { isError: { true: { color: 'error.default' } } },
});

export const adminSection_divider = css({ my: '4' });

export const adminInfo = css({ display: 'grid', gap: '2.5', minW: '0' });

export const adminInfo_header = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

export const adminInfo_title = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
});

export const adminInfo_list = css({ display: 'grid', gap: '1.5', m: '0' });

export const adminInfo_row = css({
  display: 'grid',
  gridTemplateColumns: 'token(sizes.20) minmax(0, 1fr)',
  alignItems: 'baseline',
  gap: '2.5',
});

export const adminInfo_label = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const adminInfo_value = css({
  m: '0',
  fontSize: 'sm',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const adminInfo_link = css({
  fontWeight: 'semibold',
  textUnderlineOffset: '0.5',
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  '& > svg': { display: 'inline', ms: '1', verticalAlign: 'middle' },
});

export const adminElement_open = css({ ms: 'auto', fontSize: 'sm' });

export const adminElement_imageLink = css({
  display: 'grid',
  placeItems: 'center',
  maxW: 'full',
});

export const adminElement_selector = css({ display: 'grid', gap: '1.5' });

export const adminElement_code = css({
  px: '3',
  py: '2.5',
  bg: 'bg.sunken',
  borderRadius: 'control.sm',
  fontSize: 'xs',
  lineHeight: 'relaxed',
  color: 'text.body',
  // 投稿者が送った値なので、改行も含めてコピーされる内容をそのまま見せる
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const adminElement_copy = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: '2.5',
});

// === ActionSection ===

export const actionSection = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '2',
});

export const deletionWarning = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  color: 'text.body',
  '& dd': { mt: '1' },
});

export const deletionReasonCount = css({
  alignSelf: 'end',
  fontSize: 'xs',
  color: 'text.secondary',
});
