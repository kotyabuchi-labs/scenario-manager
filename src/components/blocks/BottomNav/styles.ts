import { css, cva } from '@/styled-system/css';

// 画面の下に浮かぶカプセル（タブ）と、右に離して置く丸いボタン（クイック操作）
export const navWrapper = css({
  position: 'fixed',
  bottom: '[var(--mobile-bottom-nav-gap)]',
  left: '4',
  right: '4',
  zIndex: 'fixed',
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  // 文字を入力している間（キーボードが開いている間）は、下へ滑らせながら消す。
  // キーボードの上に高さを縮める端末（interactive-widget=resizes-content）では、入力欄とキーボードの間に挟まるため。
  // 戻すときは少し待ってから出す。入力欄から下のボタンを押した瞬間にナビが戻ると、指を離す位置がナビに変わり、ボタンが押されない
  transitionProperty: '[opacity, transform, visibility]',
  transitionDuration: 'normal',
  transitionTimingFunction: 'standardOut',
  transitionDelay: 'fast',
  'body:has(:is(input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=range], [type=color], [type=file], [readonly]), textarea:not([readonly]), [contenteditable=true]):focus) &':
    {
      visibility: 'hidden',
      // biome-ignore lint/plugin: 隠すときは透明にする（不透明度のトークンは中間の段しか無い）
      opacity: '[0]',
      transform: 'translateY(calc(100% + var(--mobile-bottom-nav-gap)))',
      transitionTimingFunction: 'standardIn',
      transitionDelay: 'fastest',
      _motionReduce: { transform: 'none' },
    },
  md: { display: 'none' },
});

export const nav = cva({
  base: {
    // タブの幅。選んでいないタブはアイコンだけ、選んでいるタブは名前も出すので広い
    '--bottom-nav-tab-width': '54px',
    '--bottom-nav-tab-width-active': '102px',
    position: 'relative',
    display: 'flex',
    flexShrink: 0,
    gap: '0.5',
    height: '[var(--mobile-bottom-nav-bar-height)]',
    p: '1',
    borderRadius: 'full',
    bg: 'bg.glass',
    backdropFilter: 'auto',
    backdropBlur: 'lg',
    boxShadow: 'glass.default',
    transitionProperty: '[height,gap,opacity,visibility]',
    transitionDuration: 'slow',
    transitionTimingFunction: 'glide',
  },
  variants: {
    collapsed: {
      true: { height: '[var(--mobile-bottom-nav-mini-height)]', gap: '0' },
      false: {},
    },
    // 縮んだ形で現在地のタブが無いときは、カプセルごと消して丸いボタンだけを残す
    empty: {
      true: {
        // biome-ignore lint/plugin: 現在地の無い縮んだカプセルは完全に透明にする。
        opacity: '[0]',
        visibility: 'hidden',
      },
      false: {},
    },
  },
  defaultVariants: { collapsed: false, empty: false },
});

// 選んでいるタブの後ろの白いカプセル。タブを切り替えると、前のタブから滑って移る
// left は「カプセルの内側の余白 4px ＋（タブの幅＋タブの間 2px）× 何番目か」
export const indicator = cva({
  base: {
    position: 'absolute',
    top: '1',
    bottom: '1',
    width: '[var(--bottom-nav-tab-width-active)]',
    borderRadius: 'full',
    bg: 'bg.raised',
    boxShadow: 'card.default',
    transitionProperty: '[left,opacity]',
    transitionDuration: 'slow',
    transitionTimingFunction: 'glide',
  },
  variants: {
    position: {
      0: { left: '[calc(4px + (var(--bottom-nav-tab-width) + 2px) * 0)]' },
      1: { left: '[calc(4px + (var(--bottom-nav-tab-width) + 2px) * 1)]' },
      2: { left: '[calc(4px + (var(--bottom-nav-tab-width) + 2px) * 2)]' },
      3: { left: '[calc(4px + (var(--bottom-nav-tab-width) + 2px) * 3)]' },
    },
    collapsed: { true: {}, false: {} },
  },
  compoundVariants: [
    {
      // 縮んだ形では、選んでいるタブと一緒に左端へ寄りながら消える
      collapsed: true,
      css: {
        left: '1',
        // biome-ignore lint/plugin: 縮んだ形では白いカプセルを出さない。
        opacity: '[0]',
      },
    },
  ],
  defaultVariants: { collapsed: false },
});

export const navTab = cva({
  base: {
    position: 'relative',
    flexShrink: 0,
    width: '[var(--bottom-nav-tab-width)]',
    height: 'full',
    borderRadius: 'full',
    overflow: 'hidden',
    color: 'text.body',
    textDecoration: 'none',
    cursor: 'pointer',
    transitionProperty: '[width,opacity,color,background-color]',
    transitionDuration: 'slow',
    transitionTimingFunction: 'glide',
    _focusVisible: { outline: 'focusRing', outlineOffset: '-0.5' },
  },
  variants: {
    active: {
      true: {
        width: '[var(--bottom-nav-tab-width-active)]',
        color: 'text.title',
      },
      false: { _hover: { bg: 'bg.hover' } },
    },
    collapsed: { true: {}, false: {} },
  },
  compoundVariants: [
    {
      // 選んでいないタブは、薄れながら幅を 0 まで縮める
      active: false,
      collapsed: true,
      css: {
        width: '0',
        // biome-ignore lint/plugin: 縮んだ形では選んでいないタブを完全に透明にする。
        opacity: '[0]',
        pointerEvents: 'none',
        transitionDuration: 'normal',
      },
    },
    {
      // 選んでいるタブは、アイコンと名前を横に並べた幅に変わる
      active: true,
      collapsed: true,
      css: {
        // 左の余白 12・アイコン 24・間 8・名前・右の余白 16。名前は 13px の全角文字（文字数はタブに CSS 変数で渡す）
        width: '[calc(60px + var(--bottom-nav-label-chars) * 13px)]',
        _hover: { bg: 'bg.hover' },
      },
    },
  ],
  defaultVariants: { collapsed: false },
});

// 縮むときは横の移動を先に、戻るときは縦の移動を先に済ませ、アイコンと名前が途中で重ならないようにする
// （トランジションは行き先の状態に書いた時間で動くので、状態ごとに縦と横の時間を変える）

// アイコンはタブの中央に置き、選ぶと上へ動く。縮んだ形では左端へ移る
export const tabIcon = cva({
  base: {
    position: 'absolute',
    top: '[50%]',
    left: '[50%]',
    display: 'flex',
    transform: '[translate(-50%, -50%)]',
    transitionProperty: '[top,left,transform]',
    transitionDuration:
      '[var(--durations-normal), var(--durations-slow), var(--durations-slow)]',
    transitionTimingFunction: 'glide',
  },
  variants: {
    active: {
      true: { top: '[calc(50% - 8px)]' },
      false: {},
    },
    collapsed: { true: {}, false: {} },
  },
  compoundVariants: [
    {
      active: true,
      collapsed: true,
      css: {
        top: '[50%]',
        left: '3',
        transform: '[translate(0, -50%)]',
        transitionProperty: '[top,left,transform]',
        transitionDuration:
          '[var(--durations-slow), var(--durations-normal), var(--durations-normal)]',
        transitionTimingFunction: 'glide',
      },
    },
  ],
  defaultVariants: { collapsed: false },
});

// 名前はアイコンの下に出る。縮んだ形ではアイコンの右へ滑って移る
export const tabLabel = cva({
  base: {
    position: 'absolute',
    left: '[50%]',
    bottom: '2',
    fontSize: 'xs',
    fontWeight: 'bold',
    lineHeight: 'tight',
    whiteSpace: 'nowrap',
  },
  variants: {
    active: {
      true: {
        // biome-ignore lint/plugin: 選んだタブの名前は完全に見せる。
        opacity: '[1]',
        transform: '[translate(-50%, 0)]',
        // アイコンが上がりきる少し後に、下から浮き上がって出る
        transitionProperty: '[opacity,transform,left,bottom,font-size]',
        transitionDuration:
          '[var(--durations-slow), var(--durations-slow), var(--durations-slow), var(--durations-normal), var(--durations-slow)]',
        transitionTimingFunction: 'glide',
        transitionDelay:
          '[var(--durations-faster), var(--durations-faster), 0s, 0s, 0s]',
      },
      false: {
        // biome-ignore lint/plugin: 選んでいないタブはアイコンだけを見せ、名前は透明にして下へ沈める。
        opacity: '[0]',
        transform: '[translate(-50%, 10px)]',
        transitionProperty: '[opacity,transform]',
        transitionDuration: '[var(--durations-slow), var(--durations-slow)]',
        transitionTimingFunction: 'glide',
      },
    },
    collapsed: { true: {}, false: {} },
  },
  compoundVariants: [
    {
      // 左の余白 12・アイコン 24・間 8 の右。縦は縮んだタブ（高さ 44）の中央
      active: true,
      collapsed: true,
      css: {
        left: '[calc(12px + 24px + 8px)]',
        bottom: '3.5',
        fontSize: 'xs-plus',
        transform: '[translate(0, 0)]',
        transitionProperty: '[opacity,transform,left,bottom,font-size]',
        transitionDuration:
          '[var(--durations-slow), var(--durations-normal), var(--durations-normal), var(--durations-slow), var(--durations-slow)]',
        transitionTimingFunction: 'glide',
        // biome-ignore lint/plugin: 縮むときは、戻るとき用の名前の待ち時間を消してすぐ動かす（待ち時間のトークンに 0 は無い）。
        transitionDelay: '[0s]',
      },
    },
  ],
  defaultVariants: { collapsed: false },
});

export const quickActions = css({
  position: 'relative',
  flexShrink: 0,
  // タブが無い（縮んだ形で現在地が無い）ときも右端に置く
  ml: 'auto',
});

export const fab = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '[var(--mobile-bottom-nav-bar-height)]',
    height: '[var(--mobile-bottom-nav-bar-height)]',
    border: 'none',
    borderRadius: 'full',
    bg: 'bg.glass',
    backdropFilter: 'auto',
    backdropBlur: 'lg',
    boxShadow: 'glass.default',
    color: 'text.body',
    cursor: 'pointer',
    transitionProperty: '[width,height,background-color,color]',
    transitionDuration: 'slow',
    transitionTimingFunction: 'glide',
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  },
  variants: {
    open: {
      // 開いている間は濃い地に × を出し、押せば閉じることを示す
      true: { bg: 'primary.default', color: 'primary.textOnPrimary' },
      false: { _hover: { bg: 'bg.raised' } },
    },
    collapsed: {
      true: {
        width: '[var(--mobile-bottom-nav-mini-height)]',
        height: '[var(--mobile-bottom-nav-mini-height)]',
      },
      false: {},
    },
  },
  defaultVariants: { open: false, collapsed: false },
});

export const speedDial_overlay = cva({
  base: {
    position: 'fixed',
    inset: '0',
    // navWrapper と同じ段に置き、DOM で後に来る navWrapper を手前に出す
    zIndex: 'fixed',
    bg: 'overlay.backdrop',
    border: 'none',
    appearance: 'none',
    cursor: 'default',
    p: '0',
    // biome-ignore lint/plugin: 下部ナビを閉じたときは背面を覆うボタンを完全に透明にする。
    opacity: '[0]',
    pointerEvents: 'none',
    transitionProperty: '[opacity]',
    transitionDuration: 'normal',
  },
  variants: {
    visible: {
      true: {
        // biome-ignore lint/plugin: 下部ナビの展開時は、背景色に設定した暗さまでバックドロップを表示する。
        opacity: '[1]',
        pointerEvents: 'auto',
      },
      false: {},
    },
  },
  defaultVariants: { visible: false },
});

// クイック操作のメニュー。丸いボタンの上に、右端をそろえて出す
export const speedDial_menu = cva({
  base: {
    position: 'absolute',
    bottom: '[calc(100% + 24px)]',
    right: '0',
    width: '[min(248px, calc(100vw - 32px))]',
    // 低い画面でも末尾の項目まで見えるよう、ボタンの上から画面の上端 16px 手前まで使う
    maxH: '[calc(100dvh - var(--mobile-bottom-nav-height) - 28px)]',
    overflowY: 'auto',
    p: '2',
    bg: 'bg.card',
    borderRadius: '3xl',
    boxShadow: 'card.hover',
    // biome-ignore lint/plugin: 下部ナビにメニューを格納するときは下方向への移動と同時にフェードアウトする。
    opacity: '[0]',
    visibility: 'hidden',
    pointerEvents: 'none',
    transform: '[translateY(8px)]',
    transitionProperty: '[opacity,transform,visibility]',
    transitionDuration: 'normal',
    transitionTimingFunction: 'ease-out',
  },
  variants: {
    visible: {
      true: {
        // biome-ignore lint/plugin: 下部ナビのメニューが所定の位置に着いたときに文字を完全に表示する。
        opacity: '[1]',
        visibility: 'visible',
        pointerEvents: 'auto',
        transform: '[translateY(0)]',
      },
      false: {},
    },
  },
  defaultVariants: { visible: false },
});
