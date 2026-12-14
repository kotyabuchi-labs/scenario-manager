import { css, cva, cx } from '@/styled-system/css';

// フィルターパネルのvariant
export const filterPanel = cva({
  base: {
    display: 'flex',
    flexDirection: 'column',
  },
  variants: {
    variant: {
      sidebar: {
        width: 'full',
        gap: '4',
      },
      bottomsheet: {
        width: 'full',
        gap: '5',
        padding: '0',
      },
      // PC の常設絞り込みパネル（項目ごとの間隔 20px）
      panel: {
        width: 'full',
        gap: '5',
      },
    },
  },
  defaultVariants: {
    variant: 'sidebar',
  },
});

// プレイ人数/時間: コンテナ幅が広い時だけ横並び
export const rangeContainer = css({
  containerType: 'inline-size',
});

export const rangeGrid = css({
  display: 'grid',
  gap: '4',
  gridTemplateColumns: '1fr',
  '@container (min-width: 540px)': {
    gridTemplateColumns: 'repeat(2, 1fr)',
  },
  '& > *': { minWidth: '0' },
});

// フィルターセクション
export const filterSection = css({
  display: 'flex',
  flexDirection: 'column',
  width: 'full',
  gap: '3',
});

export const filterSection_label = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.body',
});

export const filterSection_content = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
});

// クリアボタン
export const clearButton = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '1.5',
  paddingY: '2',
  fontSize: 'sm',
  fontWeight: 'normal',
  color: 'text.secondary',
  cursor: 'pointer',
  _hover: {
    color: 'text.title',
  },
});

// スライダーコンテナ
export const sliderContainer = css({
  paddingX: '1',
});

// ===== panel バリアント（PC の常設絞り込みパネル） =====

// fieldset の既定の余白・枠を消す（checkboxList と同じ）
export const rangeField = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2.5',
  minWidth: '0',
  m: '0',
  p: '0',
  border: 'none',
});

// ラベル（左）と現在の範囲（右・太字）
export const rangeField_header = css({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '2',
});

// 「条件」の枠を外したため、システム・タグの見出し（checkboxList_legend）と同じ見た目にそろえる
export const rangeField_label = css({
  fontSize: 'md',
  fontWeight: 'medium',
  color: 'text.body',
});

export const rangeField_value = css({
  fontSize: 'sm',
  fontWeight: 'semibold',
  color: 'text.title',
});

// システム・タグのチェックボックスの縦リスト
export const checkboxList = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5',
  minWidth: '0',
  m: '0',
  p: '0',
  border: 'none',
});

export const checkboxList_legend = css({
  p: '0',
  pb: '2.5',
  fontSize: 'md',
  fontWeight: 'medium',
  color: 'text.body',
});

// 行全体がラベル。ホバーで地を明るくし（bg.hover）、名前に下線を出す（group）
const checkboxRow = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  width: 'full',
  px: '2',
  py: '2',
  borderRadius: 'lg-plus',
  textAlign: 'left',
  fontSize: 'sm',
  cursor: 'pointer',
  transitionProperty: '[background-color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _hover: { bg: 'bg.hover' },
  _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
});

export const checkboxRowClassName = cx('group', checkboxRow);

export const checkboxMark = cva({
  base: {
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    boxSize: '4',
    borderWidth: 'hairline',
    borderStyle: 'solid',
    borderRadius: 'sm',
    fontSize: 'xs',
    color: 'text.white',
  },
  variants: {
    state: {
      none: { bg: 'bg.card', borderColor: 'border.default' },
      include: { bg: 'primary.default', borderColor: 'primary.default' },
      exclude: { bg: 'neutral.solid', borderColor: 'neutral.solid' },
    },
  },
});

export const checkboxName = cva({
  base: {
    flex: '1',
    minWidth: '0',
    overflowWrap: 'anywhere',
    color: 'text.body',
  },
  variants: { isExcluded: { true: { color: 'text.secondary' } } },
});

export const checkboxExclusionBadge = css({ flexShrink: 0 });

// 「他N件を表示／閉じる」
const checkboxListMoreButton = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  width: 'full',
  px: '2',
  py: '2',
  borderRadius: 'lg-plus',
  fontSize: 'xs',
  color: 'text.secondary',
  textAlign: 'left',
  cursor: 'pointer',
  transitionProperty: '[background-color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _hover: { bg: 'bg.hover', color: 'text.body' },
  _focusVisible: {
    outline: 'focusRing',
    outlineOffset: '0.5',
  },
});

export const checkboxList_moreButtonClassName = cx(
  'group',
  checkboxListMoreButton,
);
