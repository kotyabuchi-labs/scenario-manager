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
  gap: '2',
  // 文字を入力している間（キーボードが開いている間）は、下へ滑らせながら消す。
  // キーボードの上に高さを縮める端末（interactive-widget=resizes-content）では、入力欄とキーボードの間に挟まるため。
  // ダイアログの中の入力欄では消さない。幕の後ろにあって挟まらず、消すと、閉じたときに丸いボタンへフォーカスを戻せない。
  // 戻すときは少し待ってから出す。入力欄から下のボタンを押した瞬間にナビが戻ると、指を離す位置がナビに変わり、ボタンが押されない
  transitionProperty: '[opacity, transform, visibility]',
  transitionDuration: 'normal',
  transitionTimingFunction: 'standardOut',
  transitionDelay: 'fast',
  // biome-ignore lint/plugin: 枠ではなく、文字を入力している間かどうかの判定に使う
  'body:has(:is(input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=range], [type=color], [type=file], [readonly]), textarea:not([readonly]), [contenteditable=true]):focus:not([aria-modal=true] *)) &':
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

// いちばん長い名前（セッション）の左右に 16px の余白を取れない画面の幅。
// 336px ＝ 選んでいるタブ 92 ＋ ほかのタブ 44×3 ＋ カプセルの内側 8 ＋ 間 8 ＋ 丸いボタン 64 ＋ 画面の左右 32。
// 選ぶタブによって名前が出たり消えたりしないよう、どのタブでもこの幅で切り替え、名前を出さずに白いカプセルを正円にする
const NARROW = '@media (max-width: 335.98px)';

// カプセルは、丸いボタンを除いた残りの幅いっぱいに広がる。
// タブは中身の幅を下限にし、余った幅を4つで等しく分ける
export const nav = cva({
  base: {
    // タブの幅の下限。選んでいないタブは押しやすい 44px、選んでいるタブは名前（12px の全角文字）の左右に 16px ずつ
    '--bottom-nav-tab-width': '44px',
    '--bottom-nav-tab-width-active':
      'calc(var(--bottom-nav-label-chars) * var(--font-sizes-xs) + 32px)',
    // 選んでいるタブが、余った幅の分け前を受け取るか（1 か 0）
    '--bottom-nav-active-grow': '1',
    [NARROW]: {
      // 正円にするため、カプセルの内側の高さと同じ幅のままにする
      '--bottom-nav-tab-width-active':
        'calc(var(--mobile-bottom-nav-bar-height) - 8px)',
      '--bottom-nav-active-grow': '0',
    },
    position: 'relative',
    display: 'flex',
    flexGrow: 1,
    minWidth: '0',
    height: '[var(--mobile-bottom-nav-bar-height)]',
    p: '1',
    borderRadius: 'full',
    bg: 'bg.glass',
    backdropFilter: 'auto',
    backdropBlur: 'lg',
    boxShadow: 'glass.default',
    transitionProperty: '[height,flex-grow,opacity,visibility]',
    transitionDuration: 'slow',
    transitionTimingFunction: 'glide',
  },
  variants: {
    collapsed: {
      true: { height: '[var(--mobile-bottom-nav-mini-height)]', flexGrow: 0 },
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

// 選んでいるタブの後ろの白いカプセル。タブを切り替えると、前のタブから滑って移る。
// タブと同じ幅と位置になるよう、カプセルの内側（100% − 左右の余白 8px）からタブの幅の下限を引いた余りを、分け合うタブの数で割って足す
export const indicator = cva({
  base: {
    '--bottom-nav-tab-share':
      'calc((100% - 8px - var(--bottom-nav-tab-width) * 3 - var(--bottom-nav-tab-width-active)) / (3 + var(--bottom-nav-active-grow)))',
    position: 'absolute',
    top: '1',
    bottom: '1',
    left: '[calc(4px + (var(--bottom-nav-tab-width) + var(--bottom-nav-tab-share)) * var(--bottom-nav-active-index))]',
    width:
      '[calc(var(--bottom-nav-tab-width-active) + var(--bottom-nav-tab-share) * var(--bottom-nav-active-grow))]',
    borderRadius: 'full',
    bg: 'bg.raised',
    boxShadow: 'card.default',
    transitionProperty: '[left,width,opacity]',
    transitionDuration: 'slow',
    transitionTimingFunction: 'glide',
  },
  variants: {
    collapsed: {
      // 縮んだ形では、選んでいるタブと一緒に左端へ寄りながら消える
      true: {
        left: '1',
        width: '[calc(100% - 8px)]',
        // biome-ignore lint/plugin: 縮んだ形では白いカプセルを出さない。
        opacity: '[0]',
      },
      false: {},
    },
  },
  defaultVariants: { collapsed: false },
});

export const navTab = cva({
  base: {
    position: 'relative',
    flexGrow: 1,
    width: '[var(--bottom-nav-tab-width)]',
    height: 'full',
    borderRadius: 'full',
    overflow: 'hidden',
    color: 'text.body',
    textDecoration: 'none',
    cursor: 'pointer',
    transitionProperty: '[width,flex-grow,opacity,color,background-color]',
    transitionDuration: 'slow',
    transitionTimingFunction: 'glide',
    _focusVisible: { outline: 'focusRing', outlineOffset: '-0.5' },
  },
  variants: {
    active: {
      true: {
        flexGrow: '[var(--bottom-nav-active-grow)]',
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
        flexGrow: 0,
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
        // 左の余白 12・アイコン 22・間 8・名前（13px の全角文字）・右の余白 16
        width:
          '[calc(58px + var(--bottom-nav-label-chars) * var(--font-sizes-xs-plus))]',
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
      // 名前を出さない幅では、中央に置いたままにする
      true: { top: '[calc(50% - 8px)]', [NARROW]: { top: '[50%]' } },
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
        [NARROW]: {
          // biome-ignore lint/plugin: 左右の余白を取れない幅では、選んだタブの名前も透明にする。
          opacity: '[0]',
        },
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
      // 左の余白 12・アイコン 22・間 8 の右。縦は縮んだタブ（高さ 44）の中央
      active: true,
      collapsed: true,
      css: {
        left: '[calc(12px + 22px + 8px)]',
        bottom: '3.5',
        fontSize: 'xs-plus',
        transform: '[translate(0, 0)]',
        // 縮んだ形は横に余裕があるので、狭い幅でも名前を出す
        [NARROW]: {
          // biome-ignore lint/plugin: 縮んだ形の名前は完全に見せる。
          opacity: '[1]',
        },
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
    maxH: '[60dvh]',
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
        // 開くときは待たずに見える状態にする。遷移の始まりは隠れた扱いで、項目にフォーカスを移せない
        transitionProperty: '[opacity,transform]',
        pointerEvents: 'auto',
        transform: '[translateY(0)]',
      },
      false: {},
    },
  },
  defaultVariants: { visible: false },
});
