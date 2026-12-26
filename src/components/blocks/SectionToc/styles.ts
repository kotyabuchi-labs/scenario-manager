import { css, cva, cx } from '@/styled-system/css';
import { hatchSelected } from '@/styles/interaction';

/**
 * SectionToc（目次）スタイル
 *
 * タブではなくアンカーリンクの一覧。縦（PC右固定向け）と横（狭幅の上部固定向け）。
 */
export const nav = cva({
  base: {
    display: 'flex',
  },
  variants: {
    orientation: {
      vertical: {
        flexDirection: 'column',
        gap: '1',
      },
      horizontal: {
        flexDirection: 'row',
        gap: '1',
        p: '1',
        minW: '0',
        overflowX: 'auto',
        // スクロールバーは控えめに
        // biome-ignore lint/plugin: 横スクロールバーを細くする thin が Panda の scrollbarWidth の型にない
        scrollbarWidth: '[thin]',
      },
    },
  },
  defaultVariants: { orientation: 'vertical' },
});

const item = cva({
  base: {
    position: 'relative',
    isolation: 'isolate',
    textDecoration: 'none',
    fontSize: 'xs',
    color: 'text.body',
    whiteSpace: 'nowrap',
    borderRadius: 'lg-plus',
    bg: 'transparent',
    transitionProperty: '[background-color]',
    transitionDuration: 'fast',
    transitionTimingFunction: 'default',
    // ホバー: 背景だけを変える（要素は動かさない）。ラベルの下線は underlineLabel 側
    _hover: {
      bg: 'bg.hover',
    },
    _focusVisible: {
      outline: 'focusRing',
      outlineOffset: '0.5',
    },
  },
  variants: {
    orientation: {
      vertical: {
        display: 'block',
        px: '3',
        py: '2',
      },
      horizontal: {
        px: '2.5',
        py: '2',
        flexShrink: '0',
      },
    },
    active: {
      // 選択中は明るい面と斜線で現在地を示す。
      true: {
        bg: 'bg.card',
        color: 'text.title',
        fontWeight: 'semibold',
        _hover: { bg: 'bg.card' },
      },
      false: {},
    },
  },
  defaultVariants: { orientation: 'vertical', active: false },
});

// 目次リンク本体のクラス。親 group（ラベル下線用）と、選択中だけの斜線を合成する
export const itemClassName = (props: {
  orientation: 'vertical' | 'horizontal';
  active: boolean;
}) => cx('group', item(props), props.active && hatchSelected);

// 選択中のラベルは下線を出さない（underlineLabel の代わりに使う）
export const itemLabelActive = css({
  textDecoration: 'none',
});

const row = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    width: 'full',
    px: '3.5',
    textDecoration: 'none',
    bg: 'transparent',
    _hover: { bg: 'bg.hover' },
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
    '&[aria-current="location"]': {
      bg: 'bg.card',
      _hover: { bg: 'bg.card' },
      // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
      '[data-indicator=ready] &': {
        bg: 'transparent',
        _hover: { bg: 'transparent' },
      },
    },
  },
  variants: {
    progress: {
      false: {
        minH: '11',
        py: '1.5',
        borderRadius: 'xl-plus',
        fontSize: 'sm',
        color: 'text.body',
        '&[aria-current="location"]': {
          color: 'text.title',
          fontWeight: 'semibold',
        },
      },
      true: {
        gap: '3',
        py: '3',
        borderRadius: '2xl',
        fontSize: 'bodyCompact',
        color: 'text.title',
        transitionProperty: 'background',
        transitionDuration: 'fast',
      },
    },
  },
  defaultVariants: { progress: false },
});

export const rowItem = (options: Parameters<typeof row>[0]) =>
  cx('group', row(options));

export const rowCheck = css({
  display: 'grid',
  placeItems: 'center',
  flexShrink: '0',
  w: '6',
  h: '6',
  borderRadius: 'lg',
  borderWidth: 'soft',
  borderStyle: 'solid',
  borderColor: 'border.control',
  '&[data-complete="true"]': {
    bg: 'primary.default',
    borderColor: 'primary.default',
    color: 'primary.textOnPrimary',
  },
});

export const rowCheckLabel = css({ srOnly: true });

export const rowNote = css({
  marginInlineStart: 'auto',
  flexShrink: '0',
  fontSize: 'xs',
  fontWeight: 'normal',
  color: 'text.secondary',
});

export const surfaceNav = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  rowGap: '1',
  columnGap: '4.5',
  minW: '0',
  p: '2.5',
  borderWidth: 'hairline',
  borderStyle: 'solid',
  borderColor: 'border.subtle',
  borderRadius: 'lg',
  bg: 'primary.subtleHover',
});
export const surfaceItem = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    minH: '8',
    fontSize: 'xs',
    color: 'primary.text',
    textDecoration: 'underline',
    textUnderlineOffset: '4px',
    _hover: { color: 'primary.hover' },
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  },
  variants: {
    active: {
      true: { fontWeight: 'semibold', textDecorationThickness: '2px' },
      false: {},
    },
  },
});
