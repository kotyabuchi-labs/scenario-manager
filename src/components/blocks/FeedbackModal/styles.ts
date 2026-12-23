import { css, cva } from '@/styled-system/css';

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

/** 添付のボタンは横に並べ、添えたものは1行ずつ使って見せる */
export const attachments = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  columnGap: '2',
  rowGap: '4.5',
});

export const screenshot = cva({
  base: { display: 'grid', justifyItems: 'start', gap: '1', minW: '0' },
  variants: { isAttached: { true: { w: 'full' } } },
});

export const screenshotPreview = css({
  display: 'flex',
  alignItems: 'center',
  gap: '4',
  w: 'full',
  p: '3',
  borderRadius: '2xl-plus',
  bg: 'bg.subtle',
});

/** 添えた画像の枠。右上の角に、外すボタンを重ねる */
export const attachmentFrame = css({
  position: 'relative',
  flexShrink: '0',
  p: '2',
  borderRadius: 'xl-plus',
  bg: 'bg.page',
});

export const attachmentRemoveButton = css({
  position: 'absolute',
  top: '-2',
  right: '-2',
  display: 'grid',
  placeItems: 'center',
  w: '6.5',
  h: '6.5',
  borderRadius: 'full',
  bg: 'bg.page',
  color: 'text.title',
  boxShadow: 'md',
  cursor: 'pointer',
  transitionProperty: 'background',
  transitionDuration: 'fast',
  // 見た目より広く、指でも押せる大きさ（44px）にする
  _before: {
    content: '""',
    position: 'absolute',
    inset: '[calc((100% - {sizes.11}) / 2)]',
    borderRadius: 'full',
  },
  _hover: { bg: 'bg.strong' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  _disabled: { cursor: 'not-allowed', color: 'text.placeholder' },
});

export const screenshotThumbnail = css({
  w: '32',
  h: '18',
  borderRadius: 'md',
  objectFit: 'contain',
});

export const selectedElement = css({
  display: 'grid',
  gap: '2.5',
  w: 'full',
  p: '3',
  borderRadius: '2xl-plus',
  bg: 'bg.subtle',
});

export const elementFrame = css({
  position: 'relative',
  display: 'grid',
  placeItems: 'center',
  minH: '18',
  p: '3',
  borderRadius: 'xl-plus',
  bg: 'bg.page',
});

/** 選んだ要素の全体を、縦横の比を保って枠に収める */
export const elementPreview = css({
  maxW: 'full',
  maxH: '45',
  objectFit: 'contain',
});

/** 画像があるときは中身が空になるので、枠の並びから外す */
export const elementStatus = css({ _empty: { position: 'absolute' } });

export const elementPlaceholder = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  fontSize: 'xs-plus',
  color: 'text.body',
});

export const elementSummary = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  minW: '0',
});

export const elementLabel = css({
  minW: '0',
  truncate: true,
  fontSize: 'sm-plus',
  fontWeight: 'semibold',
  color: 'text.title',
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

/** 注意書きの2行目 */
export const noticeLine = css({ display: 'block' });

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
