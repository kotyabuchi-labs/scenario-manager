import { css, cva, cx } from '@/styled-system/css';

// 一覧の無名の @container は、呼び出し側で最も近いサイズコンテナの幅を参照する。
const desktopList = '@container (min-width: 1072px)';

// PandaCSS が静的抽出できるよう、詳細のクエリキーはリテラルで書く。
// 画像の sizes に使う定数は、下記のコンテナクエリと同じ 920px にそろえる。
export const DETAIL_PANEL_MIN_WIDTH = '920px';

// スマホでページ全体を占める面（一覧・詳細と、一覧に並べる列）は、地・線・角丸を外して余白を重ねない。
// 同じファイル内の定数なので PandaCSS の静的抽出で追える。
const phoneFlatSurface = {
  bg: 'transparent',
  // biome-ignore lint/plugin: 影を解除する none が Panda の shadows トークンにない
  boxShadow: '[none]',
  borderRadius: 'square',
  // 角丸が無いので切り取る必要がない。中の sticky をページのスクロールに対して効かせる。
  overflow: 'visible',
} as const;

export const surface = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: '0',
    minHeight: '0',
    bg: 'bg.panel',
    // biome-ignore lint/plugin: パネルの内側を border.panel の 1px の線で囲む影トークンがない
    boxShadow: '[inset 0 0 0 1px token(colors.border.panel)]',
    borderRadius: '3xl-plus',
    overflow: 'hidden',
  },
  variants: {
    layout: {
      filter: {},
      list: {
        '--scroll-area-overflow-y': 'visible',
        // 角丸で切り取りつつ、中の sticky をページのスクロールに対して効かせる
        overflow: 'clip',
        // スマホではページ全体が一覧なので、面で囲まずページの地に直接並べる
        mdDown: phoneFlatSurface,
        [desktopList]: {
          '--scroll-area-overflow-y': 'auto',
          maxHeight: 'desktopContentHeight',
        },
      },
      compact: {
        position: 'relative',
        height: 'desktopContentHeight',
        minHeight: 'md',
      },
      // 詳細は外側の ScrollArea を使う。clip で角丸を保ちつつ目次の sticky を効かせる。
      detail: {
        containerType: 'inline-size',
        containerName: 'browse-panel-detail',
        overflow: 'clip',
        mdDown: phoneFlatSurface,
      },
    },
  },
});

const scrollbarInset =
  '[calc(token(spacing.1.5) - token(sizes.scrollbarThumbInset))]';
const panelInset =
  '[calc(token(spacing.0.5) + token(sizes.scrollbarThumbInset))]';

export const scrollArea = cva({
  base: { flex: '1', minHeight: '0' },
  variants: {
    layout: {
      filter: { px: scrollbarInset, py: '3' },
      list: { [desktopList]: { px: scrollbarInset, py: '3' } },
      compact: { px: '0.5', pb: '3' },
    },
  },
});

export const viewport = cva({
  variants: {
    layout: {
      // 左右は外枠 3px、スクロールバーの空き 16px、内側 5px で 24px。
      // 上下は外枠 12px、内側 12px で 24px。
      filter: { px: panelInset, py: '3' },
      list: {
        px: '6',
        py: '7',
        // 面を外したスマホでは、左右の余白はページの外枠に任せる
        mdDown: { px: '0', py: '0' },
        [desktopList]: { px: panelInset, py: '3' },
      },
      compact: { px: '0.5', pb: '3' },
    },
  },
});

// 一覧と並べる列（layout="filter"）も、スマホでは一覧と同じく面を外して地に並べる。
// 列と一覧を並べる格子の側に付ける。列をカードのまま重ねる画面（日程調整）では付けない
export const flatColumnsOnPhone = css({
  mdDown: {
    '& > [data-browse-panel=filter]': {
      ...phoneFlatSurface,
      // 中でスクロールさせないと、重ねて出るスクロールバーの分の余白も付かない
      '--scroll-area-overflow-y': 'visible',
    },
    // ScrollArea の外枠と、その中のスクロールする領域の余白
    '& > [data-browse-panel=filter] > div, & > [data-browse-panel=filter] > div > div':
      { px: '0', py: '0' },
  },
});

/** 一覧の画面の格子。広いときは、左に絞り込みなどの列、右に一覧を並べる */
export const browseLayout = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  gap: '5',
  '@container two-pane-shell (min-width: 1072px)': {
    gridTemplateColumns: 'token(sizes.sidePanelWidth) minmax(0, 1fr)',
  },
});

/** browseLayout の左の列。並べられる幅のときだけ出す */
export const browseSideColumn = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': {
    display: 'flex',
    flexDirection: 'column',
    maxH: 'desktopContentHeight',
  },
});

export const fixedHeader = cva({
  base: { px: '5.5', pt: '4.5', pb: '3.5' },
  variants: { layout: { compact: { px: '5', pt: '6', pb: '4' } } },
});

const detailPadding = css({
  p: '4',
  mdDown: { px: '0', py: '0' },
  '@container browse-panel-detail (min-width: 920px)': { p: '10' },
});

const detailLayout = cva({
  variants: {
    layout: {
      withToc: {
        display: 'flex',
        flexDirection: 'column',
        gap: '4',
        // 狭いときは目次ボタンを、広いときは右列を表示する。
        '& > [data-browse-panel-detail-aside]': { display: 'none' },
        '@container browse-panel-detail (min-width: 920px)': {
          display: 'grid',
          gridTemplateColumns: '[minmax(0, 1fr) 280px]',
          alignItems: 'start',
          gap: '12',
          '& > [data-browse-panel-detail-aside]': { display: 'flex' },
          '& > [data-browse-panel-detail-toc]': { display: 'none' },
          '& > article > section': { scrollMarginTop: '10' },
        },
      },
      withIntro: {
        '& > article': { display: 'grid', gap: '6' },
        '@container browse-panel-detail (min-width: 920px)': {
          '& > article': {
            gridTemplateColumns: '[minmax(0, 1fr) 380px]',
            gridTemplateRows: 'auto 1fr',
            alignItems: 'start',
            gap: '7',
          },
          '& > article > aside, & > article > [data-browse-panel-detail-aside]':
            {
              gridColumn: '2',
              gridRow: '1 / span 2',
              position: 'sticky',
              top: '4',
            },
          '& > article > [data-browse-panel-detail-body]': {
            gridColumn: '1',
            gridRow: '2',
          },
        },
      },
    },
  },
});

export const detailContent = (options?: Parameters<typeof detailLayout>[0]) =>
  cx(detailPadding, detailLayout(options));

export const headingGroup = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  minW: '0',
});

export const headingRow = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '2.5',
  },
  variants: {
    layout: {
      filter: {},
      // 見出しの箱は字面の高さに切り詰めるので、行の高さは並べる操作の高さで決める。
      // 操作の有無で行の高さ（＝下の中身の位置）が画面ごとに変わらないようにする。
      list: { minH: 'control.md' },
      // 列が狭いときは見出しを折らず、「絞り込み」を次の行に回す
      compact: { gap: '2', minH: 'control.sm' },
      detail: {},
    },
  },
});

const detailSectionTypography = {
  color: 'text.title',
  fontSize: 'xl',
  fontWeight: 'semibold',
} as const;

export const heading = cva({
  base: {
    fontSize: 'md',
    fontWeight: 'semibold',
    letterSpacing: 'tight',
    color: 'text.title',
    overflowWrap: 'anywhere',
  },
  variants: {
    layout: {
      filter: {},
      // 大きい見出しは書体の上下の余白の差で字面が箱の中心より下がり、横の件数が浮いて見える。
      // 字面の高さに箱を合わせ、件数や操作と字面の中心でそろえる。
      list: {
        fontSize: '2xl-plus',
        letterSpacing: 'slightlyTight',
        textTrim: true,
      },
      compact: {
        textTrim: true,
        fontSize: '2xl',
        letterSpacing: 'slightlyTight',
        whiteSpace: 'nowrap',
      },
      detail: {
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '2.5',
        ...detailSectionTypography,
      },
    },
  },
});

export const browseDetailTitle = css({
  color: 'text.title',
  fontSize: '3xl-plus',
  fontWeight: 'bold',
  lineHeight: 'tight',
  letterSpacing: 'slightlyTight',
  overflowWrap: 'anywhere',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const browseDetailSectionTitle = css(detailSectionTypography);

export const compactHeader = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
});

export const browseCompactBackLink = cx(
  'group',
  css({
    alignSelf: 'flex-start',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '2',
    p: '1.5',
    borderRadius: 'md',
    color: 'text.body',
    fontSize: 'sm',
    textDecoration: 'none',
    _hover: { color: 'text.title' },
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  }),
);

export const compactHeading = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2.5',
  minW: '0',
});

export const compactSummary = css({
  color: 'text.secondary',
  fontSize: 'xs',
  overflowWrap: 'anywhere',
});

export const compactSummaryText = css({ lineClamp: 3 });

export const browseCompactRow = css({
  display: 'flex',
  alignItems: 'start',
  minW: '0',
  gap: '3',
  p: '3',
  borderRadius: '2xl-plus',
  color: 'text.body',
  transitionProperty: 'background',
  transitionDuration: 'fast',
  _hover: { bg: 'bg.hover' },
  _currentPage: { bg: 'bg.card' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const browseCompactRows = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
  listStyle: 'none',
});

/** 縮めた一覧の、行の代わりに出す知らせ（失敗・0件） */
export const browseCompactNotice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '3',
  p: '3',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const compactRow_leading = css({ flexShrink: '0', display: 'flex' });

export const compactRow_text = css({
  display: 'flex',
  flexDirection: 'column',
  flex: '1',
  minW: '0',
  gap: '1',
  overflowWrap: 'anywhere',
});

export const compactRow_eyebrow = css({
  fontSize: 'xs',
  color: 'text.secondary',
});

export const compactRow_title = css({
  color: 'text.title',
  fontSize: 'sm',
  fontWeight: 'semibold',
  lineHeight: 'snug',
  lineClamp: 2,
  'a:not([aria-current="page"]):is(:hover, :focus-visible) &': {
    textDecoration: 'underline',
  },
});

export const compactRow_summary = css({ fontSize: 'xs', color: 'text.body' });

export const actionSpacer = css({ flexGrow: '1' });

export const headingWithDescription = css({ minWidth: '0' });

export const description = css({
  fontSize: 'sm',
  color: 'text.secondary',
  mt: '1',
});
