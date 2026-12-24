import { defineTokens } from '@pandacss/dev';

export const zIndex = defineTokens.zIndex({
  // 同じスタッキングコンテキスト内の重なり
  raised: { value: 1 },
  localOverlay: { value: 2 },
  floatingControl: { value: 3 },
  localDropdown: { value: 10 },
  /** 粘着要素（sticky header等） */
  sticky: { value: 100 },
  /** ドロップダウン、ポップオーバー、セレクト等（モーダル内のSelectにも対応するため modal より高い値） */
  dropdown: { value: 1350 },
  /** 固定要素（FAB等） */
  fixed: { value: 1100 },
  /** オーバーレイ背景 */
  overlay: { value: 1200 },
  /** モーダル、ダイアログ */
  modal: { value: 1300 },
  /** 画面の要素を選ぶ間の案内と枠。画面のどの要素よりも手前に出す */
  picker: { value: 1400 },
});
