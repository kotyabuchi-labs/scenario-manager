import { css } from '@/styled-system/css';

export const form = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4.5',
});

export const categoryGrid = css({
  display: 'grid',
  // スマホでも4つを1行に並べ、種類の選択が画面を占めすぎないようにする
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: { base: '1', sm: '2' },
});

export const categoryTile = css({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: { base: '1', sm: '1.5' },
  minH: { base: '16', sm: '18' },
  py: '2',
  px: { base: '0', sm: '1' },
  borderRadius: '2xl',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'transparent',
  bg: 'bg.subtle',
  color: 'text.body',
  // 4つ並べたスマホの幅（1つ約 80px）でも「画面・操作性」を1行に収める
  fontSize: { base: 'xs', sm: 'xs-plus' },
  fontWeight: 'semibold',
  textAlign: 'center',
  cursor: 'pointer',
  transitionProperty: 'common',
  transitionDuration: 'fast',
  _hover: {
    bg: 'bg.card',
    borderColor: 'border.subtle',
  },
  _checked: {
    bg: 'bg.card',
    borderColor: 'primary.text',
    color: 'text.title',
    // Panda はホバーを選択済みより後に出すので、選択済みの中でホバーを上書きする（スマホはタップした要素がホバー扱いのまま残る）
    _hover: { borderColor: 'primary.text' },
  },
  '&:has(input:focus-visible)': {
    outline: 'focusRing',
    outlineOffset: '1',
  },
});

export const screenshot = css({
  display: 'grid',
  justifyItems: 'start',
  gap: '1',
  minW: '0',
});

export const screenshotPreview = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  maxW: 'full',
  p: '2',
  borderRadius: 'xl',
  bg: 'bg.subtle',
});

export const screenshotThumbnail = css({
  w: '14',
  h: '10',
  flexShrink: 0,
  borderRadius: 'md',
  objectFit: 'contain',
});

export const screenshotFilename = css({
  minW: '0',
  truncate: true,
  fontSize: 'sm',
  color: 'text.body',
});

export const notice = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '1.5',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const noticeIcon = css({
  flexShrink: 0,
});

export const similarFeedback = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2.5',
  fontSize: 'xs-plus',
  color: 'text.body',
});

export const similarFeedbackPrompt = css({
  flexGrow: 1,
});

export const emptyStatus = css({
  srOnly: true,
});

export const successMessage = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  pt: '2',
  pb: '1',
  fontSize: 'sm-plus',
  color: 'text.success',
});

export const successDetails = css({
  display: 'grid',
  gap: '1',
  fontSize: 'sm',
  color: 'text.body',
});

export const successIcon = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
  w: '8',
  h: '8',
  borderRadius: 'full',
  bg: 'primary.subtle',
  color: 'text.success',
});

export const rateLimitMessage = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2.5',
  px: '2',
  pt: '5',
  pb: '1',
  fontSize: 'sm',
  textAlign: 'center',
  color: 'text.body',
});

export const rateLimitIcon = css({
  display: 'grid',
  placeItems: 'center',
  w: '14',
  h: '14',
  borderRadius: 'full',
  bg: 'warning.subtle',
  color: 'warning.text',
});

export const rateLimitTitle = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const feedbackLink = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '1',
  color: 'primary.text',
  fontWeight: 'semibold',
  textDecoration: 'underline',
  _disabled: {
    cursor: 'not-allowed',
    color: 'text.secondary',
  },
  _focusVisible: {
    outline: 'focusRing',
    outlineOffset: '1',
  },
});

export const srOnly = css({ srOnly: true });
