import { css, cx } from '@/styled-system/css';

export const contentArea_upcoming = css({
  w: 'full',
  minW: '0',
  display: 'flex',
  flexDirection: 'column',
  gap: '7',
});

// モックどおり、区画は面で囲まず、見出しとカードの並びだけで区切る
export const sessionSection = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '4',
  minW: '0',
});
export const sectionTitle = css({
  fontSize: 'lg',
  fontWeight: 'medium',
  color: 'text.body',
});
export const sectionToggle = cx(
  'group',
  css({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3',
    py: '1',
    borderRadius: 'md',
    cursor: 'pointer',
    textAlign: 'start',
    _focusVisible: { outline: 'focusRing', outlineOffset: '0.5' },
  }),
);
// 開いているときは上向き、閉じているときは下向き
export const sectionCaret = css({
  flexShrink: '0',
  'button[aria-expanded=true] &': { transform: 'rotate(180deg)' },
});
export const sectionNote = css({
  fontSize: 'sm',
  fontWeight: 'normal',
  color: 'text.secondary',
});

export const sectionContent = css({ minW: '0' });

// 取得失敗・読み込み中・空の状態。区画の中で控えめに出す
export const sectionNotice = css({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '2.5',
  py: '5',
  textAlign: 'center',
  fontSize: 'sm',
  color: 'text.secondary',
});

export const srOnly = css({ srOnly: true });

// 並び替えの幅はシナリオ一覧（ScenarioListPanel）と揃える
export const sortSelectWrapper = css({ width: '32' });

// 「絞り込み」と表示形式の段。
// スマホは見出しの下の段で、左に「絞り込み」、右に表示形式を置く。
// md 以上は段を解いて見出しの行に並べ、「絞り込み」は並び替えの右、表示形式はその下の段の右端に置く
export const headerSubRow = css({
  display: 'flex',
  alignItems: 'center',
  gap: '2',
  flexBasis: 'full',
  md: { display: 'contents' },
});

export const viewToggle = css({
  display: 'flex',
  justifyContent: 'flex-end',
  ml: 'auto',
  md: { flexBasis: 'full', ml: '0' },
});
