import { creationLayout } from '@/components/blocks/CreationLayout';
import { policyNoteStyles } from '@/components/blocks/PolicyNote';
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
  // fieldset は中身の幅より縮まないので、長いシステム名で隣の欄に重なる
  '& > *': { minW: '0' },
});

export const fieldWithDuplicate = css({
  display: 'grid',
  gap: '1',
});

export const duplicateNote = css({ fontSize: 'xs' });

export const playConditions = css({
  display: 'grid',
  gap: '6',
  md: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});

/** @internal Story だけで使う */
export const previewStoryFrame = css({
  md: { maxW: 'sidePanelWidth', mx: 'auto' },
});

export const submitBar = cx(
  creationLayout.creationSubmitBar,
  // 1列ではプレビューのあとに登録操作を表示する。
  css({ order: 1 }),
);

export const termsNote = cx(
  policyNoteStyles.note,
  css({
    flexGrow: '1',
    flexBasis: 'full',
    '@container two-pane-shell (min-width: 1072px)': { flexBasis: '0' },
  }),
);

export const skeletonHandoutOptions = css({
  display: 'grid',
  gap: '2',
  sm: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' },
});
