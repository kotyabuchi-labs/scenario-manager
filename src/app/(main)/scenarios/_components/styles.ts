import { css, cva, cx } from '@/styled-system/css';
import { systemText, systemTint } from '@/styles/systemColor';

/**
 * シナリオ一覧のスタイル
 */

// ScenarioCard スタイル（グリーントーンのモック準拠）
// 影も境界線も使わず、カード面（bg.card）とパネルの明るさの差で分ける。
// ホバーでは動かさず、面を白に寄せるだけ。
export const scenarioCard = cva({
  base: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: '2.5',
    bg: 'bg.card',
    borderRadius: '3xl',
    p: '2',
    pb: '3.5',
    color: 'text.body',
  },
  variants: {
    variant: {
      link: {
        isolation: 'isolate',
        transitionProperty: 'background',
        transitionDuration: 'fast',
        transitionTimingFunction: 'default',
        _hover: { bg: 'bg.cardHover' },
        '&:has(a:focus-visible)': {
          outline: 'focusRing',
          outlineOffset: '0.5',
        },
      },
      preview: {
        shadow: 'card.default',
      },
    },
  },
  defaultVariants: { variant: 'link' },
});

export const scenarioCardInteractive = cx('group', scenarioCard());

export const scenarioCardLink = css({
  color: 'text.title',
  cursor: 'pointer',
  textDecoration: 'none',
  _after: {
    content: '""',
    position: 'absolute',
    inset: '0',
    borderRadius: '3xl',
    zIndex: 'raised',
  },
  _focusVisible: { outline: 'none' },
});

const cardThumbnailStyle = css.raw({
  position: 'relative',
  height: '40',
  bg: 'bg.subtle',
  overflow: 'hidden',
  borderTopLeftRadius: 'square',
  borderTopRightRadius: '2xl-plus',
  borderBottomLeftRadius: '2xl-plus',
  borderBottomRightRadius: '2xl-plus',
});

export const cardThumbnail = css(cardThumbnailStyle);

// 左上はシステム名ラベルの分だけ角を立てている。ラベルの無いスケルトンは、ほかの3すみと同じ角丸にする
export const cardThumbnailSkeleton = css(cardThumbnailStyle, {
  borderTopLeftRadius: '2xl-plus',
});

export const cardThumbnailImage = css({
  objectFit: 'cover',
  // ホバーでは拡大せず、わずかに明るくするだけ
  transitionProperty: '[filter]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _groupHover: {
    filter: '[brightness(1.04)]',
  },
});

export const cardThumbnailPlaceholder = css({
  width: 'full',
  height: 'full',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '1.5',
});

/** 画像の無いサムネイル: システムの色＋白の斜線 */
// アイコンと「No Image」の文字は、システム名ラベルと同じ色（systemText）を継承する
export const cardThumbnailPlaceholderWithTint = cx(
  cardThumbnailPlaceholder,
  systemTint,
  systemText,
);

export const cardThumbnailPlaceholderIcon = css({
  w: '6',
  h: '6',
});

export const cardThumbnailPlaceholderText = css({
  fontSize: 'xs',
  fontWeight: 'medium',
});

// システム名ラベル（CSS mask による逆角丸カットアウト）
export const cardSystemLabel = css({
  position: 'absolute',
  top: '0',
  left: '0',
  maxW: '[70%]',
  pt: '0',
  pb: '1',
  pl: '0',
  pr: '1',
  display: 'flex',
  alignItems: 'center',
  // カード面と同色にしてカード角の切り欠きとして見せる（ホバーで面と一緒に白へ）
  bg: 'bg.card',
  borderBottomRightRadius: 'xl-plus',
  transitionProperty: '[background-color]',
  transitionDuration: 'fast',
  transitionTimingFunction: 'default',
  _groupHover: {
    bg: 'bg.cardHover',
  },
  _before: {
    content: '""',
    position: 'absolute',
    top: '0',
    left: '[100%]',
    w: '3',
    h: '3',
    // biome-ignore lint/plugin: タブの擬似要素に親の背景を継承する
    bg: '[inherit]',
    maskImage:
      '[radial-gradient(circle at 100% 100%, transparent 11.5px, black calc(11.5px + 1px))]',
  },
  _after: {
    content: '""',
    position: 'absolute',
    top: '[100%]',
    left: '0',
    w: '3',
    h: '3',
    // biome-ignore lint/plugin: タブの擬似要素に親の背景を継承する
    bg: '[inherit]',
    maskImage:
      '[radial-gradient(circle at 100% 100%, transparent 11.5px, black calc(11.5px + 1px))]',
  },
});

// システム名テキスト（色はシステム別）
const cardSystemLabelTextBase = css({
  px: '2',
  py: '0.5',
  fontSize: 'xs',
  fontWeight: 'bold',
  truncate: true,
});

/** システム名ラベルの文字。サムネイルの地と同じ系統の濃い色 */
export const cardSystemLabelText = cx(cardSystemLabelTextBase, systemText);

export const cardContent = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2',
  flex: '1',
  px: '2.5',
});

export const cardTitle = css({
  fontSize: 'md',
  fontWeight: 'bold',
  color: 'text.title',
  lineClamp: 2,
  lineHeight: 'tight',
  textWrap: 'balance',
});

export const cardMeta = css({
  display: 'flex',
  alignItems: 'center',
  gap: '3.5',
  fontSize: 'xs',
  color: 'text.secondary',
});

export const cardMetaItem = css({
  display: 'flex',
  alignItems: 'center',
  gap: '1.5',
});

export const cardMetaIcon = css({
  w: '3.5',
  h: '3.5',
  color: 'text.secondary',
});

export const cardTags = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '1.5',
});

export const cardDescription = css({
  fontSize: 'xs',
  color: 'text.secondary',
  lineClamp: 3,
  lineHeight: 'relaxed',
});

// ScenarioList スタイル
export const scenarioListContainer = css({
  display: 'grid',
  // カードは212px以上を確保し、画面がそれより狭い場合だけ幅に収める。
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
  gap: '5',
});

// 空状態コンテナ（Pencilデザイン準拠）
export const scenarioListEmpty = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  flex: '1',
  py: '10',
  gap: '5',
});

// 空状態アイコンフレーム（80x80 円形）
export const scenarioListEmptyIconFrame = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  w: '16',
  h: '16',
});

export const scenarioListEmptyIcon = css({
  w: '8',
  h: '8',
  color: 'text.secondary',
});

export const scenarioListEmptyText = css({
  fontSize: 'md',
  fontWeight: 'semibold',
  color: 'text.title',
  textAlign: 'center',
});

export const scenarioListEmptySubtext = css({
  fontSize: 'xs',
  fontWeight: 'normal',
  color: 'text.secondary',
  textAlign: 'center',
});

// 空状態アクションボタン群
export const scenarioListEmptyActions = css({
  display: 'flex',
  gap: '3.5',
});

// ページスタイル
export const pageContainer = css({
  display: 'flex',
  flexDirection: 'column',
  flex: '1',
});
