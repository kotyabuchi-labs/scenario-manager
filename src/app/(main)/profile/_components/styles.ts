import { css } from '@/styled-system/css';

export const preview_body = css({
  display: 'grid',
  gap: '4',
});

export const preview_subtitle = css({
  color: 'text.secondary',
  fontSize: 'sm',
  fontWeight: 'semibold',
  mt: '2',
});

export const preview_card = css({
  bg: 'bg.card',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: '3xl-plus',
  boxShadow: 'card.default',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2',
  p: '5',
  overflowWrap: 'anywhere',
});

/** 画像の右下に、アイコンの出どころを重ねる */
export const preview_avatar = css({ position: 'relative' });

export const preview_avatarSource = css({
  position: 'absolute',
  right: '-1',
  bottom: '-1',
  display: 'grid',
  placeItems: 'center',
  p: '1',
  borderRadius: 'full',
  bg: 'bg.card',
});

export const preview_name = css({
  color: 'text.title',
  fontSize: 'lg',
  fontWeight: 'semibold',
  textAlign: 'center',
});

export const preview_handle = css({
  color: 'text.secondary',
  fontSize: 'sm',
  textAlign: 'center',
});

export const preview_bio = css({
  color: 'text.body',
  fontSize: 'sm',
  mt: '1',
  whiteSpace: 'pre-wrap',
  '&[data-empty="true"]': { color: 'text.placeholder' },
});

export const form_fields = css({
  display: 'grid',
  alignItems: 'start',
  gap: '4',
  md: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});

export const field = css({
  display: 'grid',
  gap: '2',
  minW: '0',
});

export const field_label = css({
  color: 'text.body',
  fontSize: 'sm',
  fontWeight: 'medium',
});

export const field_required = css({
  ms: '1',
  color: 'error.text',
  fontSize: 'xs',
});

export const field_hint = css({
  color: 'text.secondary',
  fontSize: 'xs',
});

export const field_count = css({
  justifySelf: 'end',
  color: 'text.secondary',
  fontSize: 'xs',
  '&[data-invalid="true"]': { color: 'error.text' },
});
