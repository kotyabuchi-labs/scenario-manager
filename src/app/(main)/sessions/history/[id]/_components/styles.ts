import {
  label as statLabel,
  note as statNote,
} from '../../../[id]/_components/SessionStats/styles';

import { browseDetailTitle } from '@/components/blocks/BrowsePanel/styles';
import { css, cx } from '@/styled-system/css';
import { systemText, systemTint } from '@/styles/systemColor';

export const endedHeader_root = css({
  display: 'grid',
  gap: '3',
});

export const endedHeader_chips = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '2',
});

export const endedHeader_systemChip = cx(
  css({
    borderRadius: 'lg-plus',
    px: '3',
    py: '1',
    fontSize: 'sm',
    fontWeight: 'semibold',
    minW: '0',
    overflowWrap: 'anywhere',
  }),
  systemTint,
  systemText,
);

export const endedHeader_meta = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  columnGap: '4.5',
  rowGap: '2',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const endedHeader_link = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2',
  minW: '0',
  color: 'text.body',
  overflowWrap: 'anywhere',
  '& > svg': { flexShrink: 0 },
  _hover: { textDecoration: 'underline' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

/** 退会した GM。利用者のページが無いのでリンクにしない */
export const endedHeader_person = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2',
  minW: '0',
  color: 'text.body',
});

export const section_root = css({
  display: 'grid',
  gap: '3',
  borderRadius: 'lg',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const section_title = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const companions_list = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))',
  gap: '3',
  listStyle: 'none',
});

export const recapFields_count = css({
  ml: 'auto',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const recap_card = css({
  display: 'grid',
  gap: '3',
  py: '5.5',
  px: '6',
  fontSize: 'md',
  color: 'text.body',
});

export const recap_result = css({
  display: 'grid',
  gap: '1',
});

export const recap_resultLabel = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

export const recap_resultValue = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const recap_body = css({
  lineHeight: 'loose',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const recap_empty = css({ color: 'text.secondary' });

export const recap_form = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const review_form = css({
  py: '5',
  px: '5.5',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  '&[hidden]': { display: 'none' },
});

export const review_error = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  px: '3.5',
  py: '3',
  borderRadius: '2xl',
  bg: 'bg.error',
  color: 'error.text',
  fontSize: 'sm',
  '& > svg': { flexShrink: 0 },
});

export const review_actions = css({
  display: 'flex',
  justifyContent: 'end',
  gap: '2.5',
});

export const review_unavailable = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const playedScenario_card = cx(
  'group',
  css({
    display: 'grid',
    gap: '3',
    minW: '0',
    p: '2',
    borderRadius: '3xl',
    bg: 'bg.card',
    color: 'text.title',
    shadow: 'card.default',
    overflowWrap: 'anywhere',
    _hover: { shadow: 'card.hover' },
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  }),
);

export const playedScenario_cover = cx(
  css({
    position: 'relative',
    h: '28',
    borderRadius: '2xl',
    overflow: 'hidden',
  }),
  systemTint,
);

export const playedScenario_image = css({ objectFit: 'cover' });

export const playedScenario_copy = css({
  display: 'grid',
  gap: '1',
  px: '2.5',
  pb: '2.5',
});

export const playedScenario_caption = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const playedScenario_reviews = css({
  fontSize: 'sm',
  color: 'text.secondary',
});

export const endedSkeleton_line = css({
  display: 'flex',
  alignItems: 'center',
  // biome-ignore lint/plugin: 読み込み後のテキストと同じ1行分の高さを確保する。
  minH: '[1lh]',
});

export const endedSkeleton_title = cx(browseDetailTitle, endedSkeleton_line);
export const endedSkeleton_scenarioCaption = cx(
  playedScenario_caption,
  endedSkeleton_line,
);
export const endedSkeleton_scenarioReviews = cx(
  playedScenario_reviews,
  endedSkeleton_line,
);
export const endedSkeleton_statLabel = cx(statLabel, endedSkeleton_line);
export const endedSkeleton_statNote = cx(statNote, endedSkeleton_line);
export const endedSkeleton_companionsTitle = cx(
  section_title,
  endedSkeleton_line,
);
