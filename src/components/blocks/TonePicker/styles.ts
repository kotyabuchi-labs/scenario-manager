import { css } from '@/styled-system/css';

export const root = css({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: { base: '2', md: '4' },
});

export const option = css({
  display: 'grid',
  alignContent: 'start',
  gap: '2',
  borderRadius: '2xl',
  cursor: 'pointer',
  '&:has(input:focus-visible)': { outline: 'focusRing', outlineOffset: '0.5' },
});

/** その配色の、画面の地の上にカードを1枚置いた見本 */
export const sample = css({
  display: 'block',
  p: { base: '2', md: '3' },
  borderRadius: '2xl',
  bg: 'mist.150',
});

export const sample_card = css({
  display: 'grid',
  gap: '1.5',
  p: '3',
  borderRadius: 'xl',
  bg: 'mist.0',
});

export const sample_title = css({
  w: '2/3',
  h: '2',
  borderRadius: 'full',
  bg: 'mist.900',
});

export const sample_text = css({
  w: 'full',
  h: '1.5',
  borderRadius: 'full',
  bg: 'mist.300',
});

export const sample_button = css({
  justifySelf: 'end',
  w: '1/2',
  h: '4',
  mt: '1',
  borderRadius: 'md',
  bg: 'accent.500',
});

export const option_name = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  // 見本が細い幅では、長い名前（「クリーム＋紺」）が折り返さないよう印の下に置く
  mdDown: { flexDirection: 'column', gap: '1' },
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
});

export const option_mark = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '5',
  h: '5',
  borderRadius: 'full',
  borderWidth: 'thin',
  borderStyle: 'solid',
  borderColor: 'text.placeholder',
  color: 'transparent',
  _checked: {
    bg: 'primary.default',
    borderColor: 'primary.default',
    color: 'text.white',
  },
});
