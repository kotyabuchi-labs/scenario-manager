import { css, cva } from '@/styled-system/css';

/**
 * SideMenu（PCグローバルナビ）スタイル
 *
 * - 外枠（aside）はアイコン列の幅だけを確保する。幅は展開しても変わらないので、メイン領域は動かない。
 * - 内側のパネルを absolute で置き、ホバー・キーボードフォーカス中だけ幅を広げてメイン領域の上に重ねる。
 * - 閉じている間のラベルは各項目の overflow で隠す（DOM には残し、アクセシブル名を保つ）。
 * モバイルは BottomNav / SpeedDialFAB が担うため非表示。
 */

export const sideMenu = css({
  display: 'none',
  lg: { display: 'block' },
  position: 'sticky',
  // アプリ外枠の余白（MainLayoutContent の p: 6）と揃え、上下に余白を残して画面に収める
  top: '6',
  alignSelf: 'flex-start',
  flexShrink: '0',
  // 閉じた列の幅 = 項目・ブランドタイルの大きさ（sizes.11 = 44px）＋パネルの左右余白（p: 3）
  width: '[calc(token(sizes.11) + token(spacing.3) * 2)]',
  height: '[calc(100dvh - token(spacing.12))]',
  // 展開したパネルをメイン領域（後続の兄弟要素）より上に重ねる
  zIndex: 'fixed',
});

export const panel = css({
  position: 'absolute',
  top: '0',
  bottom: '0',
  left: '0',
  // 選択中の面（SelectionIndicator）を項目の背面に置く
  isolation: 'isolate',
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  width: 'full',
  // 上下左右の余白を揃える。閉じた列の幅（sideMenu の width）もこの値から求めている
  p: '3',
  overflowX: 'hidden',
  overflowY: 'auto',
  // 内側の項目の角丸（radii.lg）に余白を足し、外側と内側の曲線を同心にする
  borderRadius: '[calc(token(radii.lg) + token(spacing.3))]',
  bg: 'bg.frame',
  transitionProperty: '[width, box-shadow]',
  transitionDuration: 'normal',
  transitionTimingFunction: 'default',
  // 閉じる遅延。ポインタが一瞬外れただけで畳まないようにする
  transitionDelay: 'faster',
  _hover: {
    width: '60',
    // デザイン原則（影なし）の例外: 展開中のパネルはメイン領域の上に本当に浮くため、影で重なりを示す。
    // 閉じた列は影を付けない
    boxShadow: 'menu.default',
    // 開く遅延。ポインタが横切っただけで開かないようにする
    transitionDelay: 'faster',
  },
  // キーボード操作中は待たせずに開く。マウスのクリックで残るフォーカスでは開いたままにしない
  _focusVisibleWithin: {
    width: '60',
    boxShadow: 'menu.default',
    // biome-ignore lint/plugin: キーボード操作時に開く遅延をなくす 0s のトークンがない
    transitionDelay: '[0s]',
  },
});

// ブランド（ホームへのリンク）
export const brand = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3',
  flexShrink: '0',
  width: 'full',
  mb: '3.5',
  overflow: 'hidden',
  borderRadius: 'lg',
  textDecoration: 'none',
  _focusVisible: {
    outline: 'focusRing',
    outlineOffset: '-0.5',
  },
});

export const brandTile = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: '0',
  width: '11',
  height: '11',
  borderRadius: 'lg',
  bg: 'primary.default',
  color: 'primary.textOnPrimary',
});

export const brandLabel = css({
  fontSize: 'md',
  fontWeight: 'bold',
  color: 'primary.default',
  whiteSpace: 'nowrap',
});

export const nav = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
});

export const bottom = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  mt: 'auto',
});

// ナビ・下部の項目。閉じた列では 44px の正方形になり、ラベルは overflow で隠れる
export const item = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    gap: '2',
    flexShrink: '0',
    width: 'full',
    height: '11',
    overflow: 'hidden',
    borderRadius: 'lg',
    bg: 'transparent',
    border: 'none',
    fontSize: 'sm',
    fontWeight: 'medium',
    textAlign: 'start',
    textDecoration: 'none',
    cursor: 'pointer',
    transitionProperty: '[background-color, color]',
    transitionDuration: 'fast',
    transitionTimingFunction: 'default',
    _focusVisible: {
      outline: 'focusRing',
      outlineOffset: '-0.5',
    },
  },
  variants: {
    active: {
      true: {
        bg: 'bg.muted',
        color: 'text.title',
        fontWeight: 'semibold',
        // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
        '[data-indicator=ready] &': {
          bg: 'transparent',
        },
      },
      false: {
        color: 'text.body',
        _hover: { bg: 'bg.subtle' },
      },
    },
  },
});

// アイコンの枠。展開してもアイコンの位置は動かない
export const itemIcon = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: '0',
    width: '11',
    height: '11',
  },
  variants: {
    active: {
      true: { color: 'text.title' },
      false: { color: 'text.body' },
    },
  },
});

export const itemLabel = css({
  whiteSpace: 'nowrap',
});
