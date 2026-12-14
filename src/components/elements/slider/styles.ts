import { css } from '@/styled-system/css';

/**
 * Slider スタイル定義 - 画面設計準拠
 */

export const slider_root = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  w: 'full',
});

export const slider_label = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'text.body',
});

export const slider_labelHidden = css({
  srOnly: true,
});

export const slider_rangeLabels = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
});

export const slider_rangeLabel = css({
  fontSize: 'xs',
  fontWeight: 'normal',
  color: 'text.secondary',
});

export const slider_valueContainer = css({
  display: 'flex',
  justifyContent: 'center',
});

export const slider_output = css({
  fontSize: 'sm',
  fontWeight: 'medium',
  color: 'primary.default',
});

export const slider_control = css({
  display: 'flex',
  alignItems: 'center',
  position: 'relative',
  h: '6',
  cursor: 'pointer',
  _disabled: {
    opacity: 'disabled',
    cursor: 'not-allowed',
  },
});

export const slider_track = css({
  position: 'relative',
  w: 'full',
  h: '1.5',
  borderRadius: 'full',
  bg: 'bg.track',
});

export const slider_range = css({
  position: 'absolute',
  h: 'full',
  borderRadius: 'full',
  bg: 'primary.default',
});

export const slider_thumb = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: '5',
  h: '5',
  borderRadius: 'full',
  // グリーントーン: 影なし・白地に深緑の枠。ホバーでは動かさない
  bg: 'bg.raised',
  borderWidth: 'thin',
  borderStyle: 'solid',
  borderColor: 'primary.default',
  cursor: 'grab',
  _active: {
    cursor: 'grabbing',
  },
  _focusVisible: {
    outlineWidth: 'thin',
    outlineStyle: 'solid',
    outlineColor: 'border.focus',
    outlineOffset: '0.5',
  },
  _disabled: {
    cursor: 'not-allowed',
  },
});

export const slider_markerGroup = css({
  position: 'relative',
  w: 'full',
  mt: '1',
});

export const slider_marker = css({
  fontSize: 'xs',
  color: 'text.secondary',
  position: 'absolute',
  transform: '[translateX(-50%)]',
});
