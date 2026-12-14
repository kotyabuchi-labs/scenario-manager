import { css } from '@/styled-system/css';

/** パネルの上のセクション面。狭い画面では下の区切り線だけを使う。 */
export const panelSectionSurface = css({
  bg: 'bg.card',
  borderRadius: { base: 'square', md: '3xl' },
  p: {
    base: '0',
    md: '6',
  },
  mdDown: {
    borderBottomWidth: 'hairline',
    borderBottomStyle: 'solid',
    borderBottomColor: 'border.subtle',
    pb: '5',
  },
});
