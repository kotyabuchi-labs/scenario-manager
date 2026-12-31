import { css, cx } from '@/styled-system/css';
import { systemTint } from '@/styles/systemColor';

export { clearButton } from '../SearchField/styles';

export const srOnly = css({ srOnly: true });

// 高さが足りないときは、入力欄を残して結果だけをスクロールさせる
export const root = css({
  display: 'flex',
  flexDirection: 'column',
  minH: '0',
});

// 行の文字の左端を入力欄とそろえるため、行の余白の分だけ外へ広げる
export const list = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  mt: '4.5',
  mx: '-2',
  minH: '0',
  overflowY: 'auto',
  borderRadius: '2xl',
  _focusVisible: { outline: 'focusRing' },
  '&[hidden]': { display: 'none' },
});

export const option = css({
  display: 'flex',
  alignItems: 'center',
  flexShrink: '0',
  gap: '3.5',
  p: '2',
  borderRadius: '2xl',
  color: 'text.title',
  cursor: 'pointer',
  transitionProperty: '[background-color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _hover: { bg: 'bg.subtle' },
  _highlighted: { bg: 'bg.muted' },
});

const thumbnailFrame = css({
  position: 'relative',
  flexShrink: '0',
  boxSize: '12',
  borderRadius: 'xl',
  overflow: 'hidden',
});

export const thumbnail = cx(thumbnailFrame, systemTint);

export const thumbnailImage = css({ objectFit: 'cover' });

export const optionText = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  flex: '1',
  minW: '0',
});

export const systemName = css({ fontSize: 'xs', color: 'text.secondary' });

export const scenarioName = css({
  fontSize: 'md',
  fontWeight: 'bold',
  overflowWrap: 'anywhere',
});

// スマホは押して開くので出さない
export const enterHint = css({
  display: 'none',
  flexShrink: '0',
  md: { display: 'block' },
});

export const keycap = css({
  px: '1.5',
  py: '0.5',
  borderRadius: 'md',
  fontFamily: 'body',
  fontSize: 'xs',
  fontWeight: 'medium',
  bg: 'bg.card',
  color: 'text.body',
});

export const seeAllIcon = css({
  display: 'flex',
  justifyContent: 'center',
  flexShrink: '0',
  w: '12',
  color: 'text.body',
});

export const seeAllText = css({
  flex: '1',
  minW: '0',
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
  overflowWrap: 'anywhere',
});

export const count = css({
  flexShrink: '0',
  px: '2',
  py: '0.5',
  mr: '1.5',
  borderRadius: 'md',
  bg: 'bg.tint',
  fontSize: 'sm',
});

export const failure = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3',
  pt: '6',
  pb: '2',
  fontSize: 'sm',
});

export const failureIcon = css({ color: 'error.text' });

export const message = css({
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.body',
  // 読み上げの領域は常に置くので、文があるときだけ余白を付ける
  '&:not(:empty)': { pt: '7', pb: '3' },
});

/** 開くキーの案内。キーボードの無いスマホでは出さない */
export const shortcutHint = css({
  display: 'none',
  md: { display: 'block' },
  ml: 'auto',
});

export const shortcutKeycap = css({
  px: '1.5',
  py: '0.5',
  borderRadius: 'md',
  fontFamily: 'body',
  fontSize: 'xs',
  fontWeight: 'medium',
  bg: 'bg.tint',
  color: 'text.body',
});
