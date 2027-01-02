import { css, cva } from '@/styled-system/css';

export const backdrop = css({
  position: 'fixed',
  inset: '0',
  bg: 'overlay.dark',
  backdropFilter: 'auto',
  backdropBlur: 'xs',
  zIndex: 'overlay',
  animationDuration: 'normal',
  _open: {
    animationName: 'fadeIn',
    animationTimingFunction: 'standardOut',
  },
  _closed: {
    animationName: 'fadeOut',
    animationTimingFunction: 'standardIn',
  },
});

export const positioner = cva({
  base: {
    // 見えている範囲（キーボードを除く）に合わせる。値は useVisualViewportBox が渡す
    position: 'fixed',
    insetInline: '0',
    top: 'var(--visual-viewport-top, 0px)',
    h: 'var(--visual-viewport-height, 100dvh)',
    // キーボードの開閉に合わせて、キーボードと同じくらいの速さで縮める・広げる（先読みは useVisualViewportBox）
    transitionProperty: '[top, height]',
    transitionDuration: 'keyboard',
    transitionTimingFunction: 'glide',
    _motionReduce: { transitionProperty: '[none]' },
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 'modal',
    p: { base: '2', md: '4' },
  },
  variants: {
    mobileSheet: {
      true: {
        alignItems: { base: 'flex-end', md: 'center' },
        p: { base: '0', md: '4' },
      },
    },
    placement: {
      center: {},
      top: { alignItems: 'flex-start', pt: { base: '12', md: '16' } },
    },
  },
});

export const content = cva({
  base: {
    // 外枠（見えている範囲）に対する割合。キーボードが開くと一緒に縮む
    '--dialog-max-height': '90%',
    bg: 'bg.card',
    borderTopRadius: '3xl-plus',
    borderBottomRadius: '3xl-plus',
    boxShadow: 'dialog.default',
    outline: 'none',
    w: 'full',
    maxH: 'var(--dialog-max-height)',
    display: 'flex',
    flexDirection: 'column',
    gap: '4.5',
    pt: { base: '5', md: '7' },
    pb: { base: '5', md: '7' },
    overflow: 'hidden',
    animationDuration: 'normal',
    _open: {
      animationName: 'slideInUp',
      animationTimingFunction: 'standardOut',
    },
    _closed: {
      animationName: 'slideOutDown',
      animationTimingFunction: 'standardIn',
    },
  },
  variants: {
    size: {
      sm: { maxW: 'dialogWidth.sm' },
      md: { maxW: 'dialogWidth.md' },
      lg: { maxW: 'dialogWidth.lg' },
    },
    mobileSheet: {
      true: {
        '--dialog-max-height': { base: '94%', md: '90%' },
        position: 'relative',
        // スマホではハンドル・見出し・本文の間隔をそれぞれの部品で決める
        gap: { base: '0', md: '4.5' },
        // 上に引っぱりすぎたときの下のすき間を ::after で埋めるため、スマホでは切り取らない
        overflow: { base: 'visible', md: 'hidden' },
        borderTopRadius: { base: '3xl', md: '3xl-plus' },
        borderBottomRadius: { base: 'square', md: '3xl-plus' },
        pt: { base: '0', md: '7' },
        // 下の余白はスクロール領域の内側に持たせ、スクロール中の本文を画面の下で見切れさせる
        pb: { base: '0', md: '7' },
        // 指を離したあと、元の位置へ戻る・下へ抜けて閉じる動き。指で動かしている間は Ark が時間を 0 にする
        transitionProperty: '[transform]',
        transitionDuration: 'normal',
        transitionTimingFunction: 'standardOut',
        _open: { animationName: { base: 'sheetIn', md: 'slideInUp' } },
        _closed: { animationName: { base: 'sheetOut', md: 'slideOutDown' } },
        _after: {
          content: '""',
          display: { base: 'block', md: 'none' },
          position: 'absolute',
          insetInline: '0',
          top: '[100%]',
          h: '12',
          bg: 'bg.card',
          pointerEvents: 'none',
        },
      },
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export const header = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '2.5',
  px: { base: '5', md: '7' },
  flexShrink: '0',
});

export const title = css({
  fontSize: 'xl',
  fontWeight: 'semibold',
  color: 'text.body',
});

export const closeButton = css({
  flexShrink: '0',
  _hover: {
    bg: 'bg.subtle',
  },
});

// 本文・失敗の帯・フッターの入れ物。ダイアログでは箱を作らず、本文だけがスクロールしてフッターは下に残る
export const scrollArea = cva({
  base: { display: 'contents' },
  variants: {
    mobileSheet: {
      // スマホのシートでは画面が狭いため、フッターも本文と一緒にスクロールさせる
      true: {
        display: { base: 'flex', md: 'contents' },
        flexDirection: 'column',
        gap: '4.5',
        // フォーカスリングをスクロール領域の端で切らない。見出しとの間は mt と pt で 12px。
        // 外枠の下の余白の代わりに pb を持ち、いちばん下までスクロールしたときだけ余白が見える
        pt: '1',
        pb: '5',
        mt: '2',
        overflowY: 'auto',
        minH: '0',
        flex: '1',
      },
    },
  },
});

export const body = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4.5',
    px: { base: '5', md: '7' },
    // フォーカスリングをスクロール領域の端で切らない。
    py: '1',
    my: '-1',
    color: 'text.body',
    overflowY: 'auto',
    minH: '0',
    flex: '1',
    _focusVisible: {
      outline: 'focusRing',
      outlineOffset: '-0.5',
      borderRadius: 'md',
    },
  },
  variants: {
    mobileSheet: {
      // スクロールは外側の入れ物に任せ、本文は中身の高さのまま並べる
      true: {
        flex: { base: 'none', md: '1' },
        overflowY: { base: 'visible', md: 'auto' },
      },
    },
    isPinned: { true: {} },
  },
  compoundVariants: [
    {
      mobileSheet: true,
      isPinned: true,
      // 本文だけをスクロールさせ、固定するものとフッターを下に残す。
      // 横向きや文字の拡大で入りきらないときは、本文をこの高さで止めて全体をスクロールさせる
      css: { flex: '1', overflowY: 'auto', minH: { base: '24', md: '0' } },
    },
  ],
});

// スマホのシートは狭く、スクロールする本文との境が分かりにくいので線を引く
export const pinnedDivider = css({
  display: { base: 'block', md: 'none' },
  mx: '5',
  flexShrink: '0',
  border: 'none',
  borderTop: 'soft',
});

// 本文の下に固定するもの
export const pinned = css({
  px: { base: '5', md: '7' },
  flexShrink: '0',
});

export const description = css({
  fontSize: 'sm-plus',
  color: 'text.body',
});

export const footer = css({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: '2.5',
  px: { base: '5', md: '7' },
  flexShrink: '0',
});

export const alert = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  mx: { base: '5', md: '7' },
  px: '3.5',
  py: '3',
  flexShrink: '0',
  borderRadius: '2xl',
  bg: 'bg.error',
  color: 'error.text',
  fontSize: 'sm',
});

export const alertIcon = css({
  flexShrink: '0',
});

// 指でつかんで下げるとシートを閉じる帯。つかみやすいよう横幅いっぱいと上下 12px をつかめる範囲にする
export const sheetGrabber = css({
  display: { base: 'flex', md: 'none' },
  justifyContent: 'center',
  alignItems: 'center',
  w: 'full',
  py: '3',
  flexShrink: '0',
  cursor: 'grab',
  userSelect: 'none',
  _active: { cursor: 'grabbing' },
  // 閉じられない間（送信中など）は掴めない見た目にする
  _disabled: { cursor: 'default' },
});

export const sheetGrabberIndicator = css({
  w: '10',
  h: '1',
  borderRadius: 'full',
  bg: 'border.default',
});
