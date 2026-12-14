import { css, cx } from '@/styled-system/css';

export const commentSection = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const commentSection_header = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
});

export const commentSection_help = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const commentList = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  listStyle: 'none',
});

export const commentCard_inner = css({
  display: 'flex',
  gap: '3',
});

export const commentCard_body = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5',
  minW: '0',
});

export const commentCard_header = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  flexWrap: 'wrap',
});

export const commentCard_nickname = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
  overflowWrap: 'anywhere',
});

export const commentCard_date = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const commentCard_content = css({
  fontSize: 'sm',
  color: 'text.body',
  lineHeight: 'relaxed',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const commentForm = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
});

export const commentForm_error = css({
  fontSize: 'sm',
  color: 'error.text',
});

export const commentForm_actions = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: '2',
  '& > button': { marginInlineStart: 'auto' },
});

export const commentSkeleton_body = cx(commentCard_body, css({ flex: '1' }));
export const commentSkeleton_submit = css({ alignSelf: 'flex-end' });
