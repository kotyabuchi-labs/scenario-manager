import { creationLayout } from '@/components/blocks/CreationLayout';
import { css, cx } from '@/styled-system/css';

export const basicMain = css({
  display: 'grid',
  gap: '6',
  alignItems: 'start',
  md: { gridTemplateColumns: 'auto minmax(0, 1fr)' },
});

export const basicFields = css({
  display: 'grid',
  gap: '4',
  minW: '0',
});

export const basicDetails = css({
  display: 'grid',
  gap: '4',
  md: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});

export const playConditions = css({
  display: 'grid',
  gap: '6',
  md: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});

export const distributionLiveRegion = css({
  '&:not(:empty)': { mt: '4' },
});

export const distributionHintContent = css({
  display: 'flex',
  gap: '2',
  alignItems: 'flex-start',
});

export const distributionHintIcon = css({
  color: 'text.secondary',
  flexShrink: '0',
});

export const distributionHintLink = css({
  justifySelf: 'start',
});

export const previewStoryFrame = css({
  md: { maxW: 'sidePanelWidth', mx: 'auto' },
});

export const submitBar = cx(
  creationLayout.creationSubmitBar,
  // 1列ではプレビューのあとに登録操作を表示する。
  css({ order: 1 }),
);

export const skeletonHandoutOptions = css({
  display: 'grid',
  gap: '2',
  sm: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' },
});
