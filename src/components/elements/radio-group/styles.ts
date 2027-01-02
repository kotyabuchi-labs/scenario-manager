import { css, cva } from '@/styled-system/css';

/**
 * RadioGroup スタイル定義
 *
 * variant:
 * - chip: チップ風のラジオボタン（丸の印つき。シナリオ登録画面など）
 * - list: 幅いっぱいの行を縦に並べる一覧（丸の印なし。絞り込みの分類など）。
 *   選択中はカードの面だけで示し（境界線なし）、ホバーは白を重ねて名前に下線を出す（モック scenario-list.mock.html の .cat を元にした）
 * - card: 選択肢の名前と説明を縦に並べる選択カード
 * - segment: 1つの帯の中に並べる切り替え（丸の印なし）。itemWidth: equal で帯を幅いっぱいにし、同じ幅に分ける
 * - option: 1つずつ離れたボタン形の選択肢（丸の印なし）。選択中は地の明るさと線で示す。
 *   横並びは同じ幅に分け、縦並びは名前と説明を左にそろえる
 */

export const radioGroup_root = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1',
});

export const radioGroup_items = cva({
  base: {
    display: 'flex',
  },
  variants: {
    variant: {
      chip: { flexWrap: 'wrap', gap: '3' },
      list: { flexDirection: 'column', gap: '1' },
      card: { flexDirection: 'column', gap: '2' },
      segment: {
        gap: '1',
        p: '1',
        bg: 'bg.muted',
      },
      option: { gap: '2' },
    },
    orientation: {
      horizontal: {},
      vertical: {},
    },
    itemWidth: {
      equal: {},
      hug: {},
    },
    size: {
      sm: {},
      md: {},
    },
  },
  compoundVariants: [
    {
      variant: 'segment',
      size: 'sm',
      css: { borderRadius: 'segment.sm' },
    },
    {
      variant: 'segment',
      size: 'md',
      css: { borderRadius: 'segment.md' },
    },
    {
      variant: 'segment',
      itemWidth: 'equal',
      css: { '& > label': { flex: '1', minW: '0', gap: '1.5', px: '1' } },
    },
    {
      variant: 'card',
      orientation: 'horizontal',
      css: {
        sm: {
          flexDirection: 'row',
          '& > label': {
            flex: '1',
            minW: '0',
          },
        },
      },
    },
    {
      variant: 'option',
      orientation: 'horizontal',
      itemWidth: 'equal',
      css: { display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'fr' },
    },
    {
      variant: 'option',
      orientation: 'horizontal',
      itemWidth: 'hug',
      css: { flexWrap: 'wrap' },
    },
    {
      variant: 'option',
      orientation: 'vertical',
      css: { flexDirection: 'column' },
    },
  ],
  defaultVariants: { variant: 'chip', itemWidth: 'equal', size: 'sm' },
});

export const radioGroup_item = cva({
  base: {
    display: 'flex',
    alignItems: 'center',
    gap: '2',
    cursor: 'pointer',
    fontSize: 'sm',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    '&:has(input:focus-visible)': {
      outline: 'focusRing',
      outlineOffset: '0.5',
    },
    _disabled: {
      opacity: 'disabled',
      cursor: 'not-allowed',
    },
  },
  variants: {
    variant: {
      chip: {
        color: 'text.body',
        px: '3',
        py: '2',
        borderRadius: 'lg',
        bg: 'bg.raised',
        boxShadow: 'input.default',
        _hover: {
          bg: 'primary.subtleHover',
          transform: '[translateY(-1px)]',
        },
        _checked: {
          bg: 'primary.subtle',
          color: 'primary.text',
          fontWeight: 'medium',
        },
        _disabled: {
          _hover: {
            bg: 'bg.raised',
            transform: 'none',
          },
        },
      },
      list: {
        width: 'full',
        // 件数の札の有無で行の高さが変わらないよう、高さをそろえる
        minH: '11',
        gap: '3',
        px: '3.5',
        py: '1.5',
        borderRadius: 'xl-plus',
        color: 'text.title',
        bg: 'transparent',
        border: 'none',
        // ホバーでは動かさず、地と下線だけを変える
        _hover: { bg: 'bg.hover' },
        // 選択中はカードの面だけで示す（境界線は付けない）
        _checked: {
          bg: 'bg.card',
          _hover: { bg: 'bg.card' },
          // 滑る面（SelectionIndicator）があるときは、項目側の面を出さない
          '[data-indicator=ready] &': {
            bg: 'transparent',
            _hover: { bg: 'transparent' },
          },
        },
      },
      card: {
        display: 'grid',
        gridTemplateColumns: '[auto minmax(0, 1fr)]',
        columnGap: '3',
        rowGap: '0.5',
        minH: '11',
        px: '3.5',
        py: '3',
        borderRadius: '2xl',
        borderWidth: 'hairline',
        borderColor: 'transparent',
        bg: 'bg.subtle',
        color: 'text.title',
        _hover: { bg: 'bg.card', borderColor: 'border.subtle' },
        _checked: {
          bg: 'bg.cardHover',
          borderColor: 'primary.text',
          // Panda はホバーを選択済みより後に出すので、選択済みの中でホバーを上書きする
          _hover: { bg: 'bg.cardHover', borderColor: 'primary.text' },
        },
      },
      segment: {
        justifyContent: 'center',
        px: '3.5',
        whiteSpace: 'nowrap',
        fontSize: 'xs',
        fontWeight: 'semibold',
        color: 'text.secondary',
        _hover: { bg: 'bg.sunken', color: 'text.body' },
        _checked: {
          bg: 'white',
          boxShadow: 'sm',
          color: 'text.body',
          _hover: { bg: 'white' },
        },
      },
      option: {
        minH: 'control.md',
        px: '3.5',
        borderRadius: 'control.md',
        borderWidth: 'hairline',
        borderStyle: 'solid',
        borderColor: 'transparent',
        bg: 'bg.sunken',
        color: 'text.title',
        fontWeight: 'semibold',
        _hover: { bg: 'bg.muted' },
        _checked: {
          bg: 'bg.cardHover',
          borderColor: 'primary.text',
          _hover: { bg: 'bg.cardHover' },
        },
        // 選べない理由を書いた説明は、薄くしない
        _disabled: {
          // biome-ignore lint/plugin: 説明を完全に見せる。薄くするのは名前と装飾だけ
          opacity: '[1]',
          _hover: { bg: 'bg.sunken' },
          '& > [aria-hidden=true], & > [data-part=item-text]': {
            opacity: 'disabled',
          },
        },
      },
    },
    orientation: {
      horizontal: {},
      vertical: {},
    },
    size: {
      sm: {},
      md: {},
    },
    hasInitial: {
      true: {},
      false: {},
    },
  },
  compoundVariants: [
    {
      variant: 'segment',
      size: 'sm',
      css: { h: 'control.sm', borderRadius: 'control.sm' },
    },
    {
      variant: 'segment',
      size: 'md',
      css: { h: 'control.md', borderRadius: 'control.md' },
    },
    {
      variant: 'option',
      orientation: 'horizontal',
      css: { justifyContent: 'center' },
    },
    {
      variant: 'option',
      orientation: 'vertical',
      css: {
        flexDirection: 'column',
        alignItems: 'start',
        justifyContent: 'center',
        gap: '0.5',
        py: '2.5',
      },
    },
    {
      variant: 'option',
      orientation: 'vertical',
      hasInitial: true,
      css: {
        display: 'grid',
        gridTemplateColumns: '[auto minmax(0, 1fr)]',
        alignItems: 'center',
        columnGap: '3',
        rowGap: '0.5',
        minH: '14',
        ps: '2.5',
        py: '2',
        // 頭文字は、名前と説明の2行に渡して左に置く
        '& > [aria-hidden=true]:has(+ [data-part=item-text] + span)': {
          gridRow: 'span 2',
        },
      },
    },
  ],
  defaultVariants: { variant: 'chip', size: 'sm' },
});

export const radioGroup_itemControl = cva({
  base: {
    w: '4',
    h: '4',
    borderRadius: 'full',
    borderWidth: 'thin',
    borderStyle: 'solid',
    borderColor: 'text.placeholder',
    transitionProperty: 'common',
    transitionDuration: 'fast',
    transitionTimingFunction: 'ease-out',
    position: 'relative',
    flexShrink: '0',
    _before: {
      content: '""',
      position: 'absolute',
      top: '[50%]',
      left: '[50%]',
      transform: '[translate(-50%, -50%) scale(0)]',
      w: '2',
      h: '2',
      borderRadius: 'full',
      bg: 'primary.text',
      transitionProperty: 'common',
      transitionDuration: 'fast',
      transitionTimingFunction: 'ease-out',
    },
    _checked: {
      borderColor: 'primary.text',
      _before: {
        transform: '[translate(-50%, -50%) scale(1)]',
      },
    },
  },
  variants: {
    variant: {
      chip: {},
      // 一覧では丸の印を出さない（選択は行の面で示す）。本物のラジオは隠し入力に残る
      list: { display: 'none' },
      card: { gridRow: 'span 2', w: '4.5', h: '4.5' },
      segment: { display: 'none' },
      option: { display: 'none' },
    },
  },
  defaultVariants: { variant: 'chip' },
});

export const radioGroup_itemText = cva({
  base: {
    userSelect: 'none',
  },
  variants: {
    variant: {
      chip: {},
      list: { flexGrow: '1' },
      card: { gridColumn: '2', fontSize: 'md', fontWeight: 'semibold' },
      segment: {},
      option: {},
    },
  },
  defaultVariants: { variant: 'chip' },
});

export const radioGroup_description = css({
  gridColumn: '2',
  fontWeight: 'normal',
  color: 'text.secondary',
  fontSize: 'xs',
  lineHeight: 'normal',
});

// 件数の札（一覧の見出しの件数バッジと同じ見た目）
export const radioGroup_count = css({ flexShrink: '0' });

export const radioGroup_srOnly = css({ srOnly: true });

export const radioGroup_initial = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: '0',
  boxSize: '9',
  borderRadius: 'xl',
  bg: 'bg.muted',
  fontSize: 'sm',
  fontWeight: 'bold',
  color: 'text.body',
});
