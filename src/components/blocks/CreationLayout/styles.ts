import { surface } from '@/components/blocks/BrowsePanel/styles';
import {
  grid,
  shell,
  twoPaneGrid,
} from '@/components/blocks/TwoPaneLayout/styles';
import { css, cx } from '@/styled-system/css';

// 2ペインに切り替わる幅は TwoPaneLayout のコンテナクエリとそろえる。

export const creationShell = shell;
export const creationGrid = cx(grid, twoPaneGrid);

export const creationSidebar = cx(
  surface({ layout: 'detail' }),
  css({
    gap: '4.5',
    px: '5',
    py: '6',
    '@container two-pane-shell (min-width: 1072px)': {
      maxH: 'desktopContentHeight',
      overflowY: 'auto',
    },
  }),
);

export const creationToc = css({
  display: 'none',
  '@container two-pane-shell (min-width: 1072px)': { display: 'block' },
});

export const creationTitle = css({
  px: '1.5',
  color: 'text.title',
  fontSize: '2xl-plus',
  fontWeight: 'semibold',
  letterSpacing: 'slightlyTight',
  overflowWrap: 'anywhere',
});

export const creationHint = css({
  display: 'grid',
  gap: '2',
  bg: 'bg.card',
  borderRadius: '3xl',
  p: '5',
});

export const creationHintTitle = css({
  color: 'text.title',
  fontSize: 'bodyCompact',
  fontWeight: 'semibold',
});

export const creationHintDescription = css({
  color: 'text.body',
  fontSize: 'supporting',
  lineHeight: 'supporting',
});

export const creationWorkspaceSurface = surface({ layout: 'detail' });

export const creationWorkspace = css({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  minW: '0',
  '@container two-pane-shell (min-width: 1072px)': {
    height: 'desktopContentHeight',
    gridTemplateColumns: 'minmax(0, 1fr) token(sizes.sidePanelWidth)',
    gridTemplateRows: 'minmax(0, 1fr) auto',
    columnGap: '2',
  },
});

export const creationScrollArea = css({
  minW: '0',
  '--scroll-area-overflow-y': 'visible',
  '@container two-pane-shell (min-width: 1072px)': {
    '--scroll-area-overflow-y': 'auto',
    py: '3',
  },
});

export const creationScrollViewport = css({
  // 1列のときも入力欄は面の内側に収める。
  px: '6',
  '@container two-pane-shell (min-width: 1072px)': { pr: '4', py: '4' },
});

export const creationSections = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5',
  minW: '0',
});

export const creationPreview = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3',
  minW: '0',
  px: '6',
  py: '7',
  '@container two-pane-shell (min-width: 1072px)': {
    gridColumn: '2',
    gridRow: '1',
    position: 'sticky',
    top: '0',
    overflowY: 'auto',
    pl: '0',
  },
});

export const creationPreviewTitle = css({
  px: '1',
  fontSize: 'supporting',
  fontWeight: 'semibold',
  color: 'text.secondary',
});

export const creationPreviewNote = css({
  px: '1',
  fontSize: 'xs',
  color: 'text.secondary',
  lineHeight: 'supporting',
});

export const creationSubmitBar = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  flexWrap: 'wrap',
  gap: '3',
  px: '6',
  py: '4',
  '@container two-pane-shell (min-width: 1072px)': {
    gridColumn: '1 / -1',
    gridRow: '2',
    // 右端を節のカードの右端にそろえ、右の列の下を右下の丸いボタンに空ける
    pr: '[calc(token(sizes.sidePanelWidth) + token(spacing.2) + token(spacing.4))]',
    borderTopWidth: 'hairline',
    borderTopStyle: 'solid',
    borderTopColor: 'border.subtle',
  },
});

export const creationSubmitHidden = css({ srOnly: true });

export const creationSection = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
  minW: '0',
  scrollMarginTop: '8',
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  borderBottomWidth: 'hairline',
  borderBottomStyle: 'solid',
  borderBottomColor: 'border.subtle',
  pb: '5',
  md: {
    bg: 'bg.card',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderColor: 'border.subtle',
    borderRadius: '3xl-plus',
    px: '6',
    pt: '7',
    pb: '6',
  },
});

export const creationSectionHeading = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
});

export const creationFieldCount = css({
  mt: '1',
  textAlign: 'right',
  fontSize: 'xs',
  color: 'text.secondary',
});
