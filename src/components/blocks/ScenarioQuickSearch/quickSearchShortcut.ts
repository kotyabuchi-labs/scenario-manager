import { isNil } from 'ramda';

/** 開いているダイアログ（Ark UI が付ける印）。閉じる動きの間は含めない */
const OPEN_DIALOG_SELECTOR = '[aria-modal="true"][data-state="open"]';

/** 開くキーを読み上げに伝える aria-keyshortcuts の値 */
export const QUICK_SEARCH_KEY_SHORTCUTS = 'Control+K Meta+K';

/** クイック検索を開くキー（Ctrl+K か ⌘K）か。 */
export const isQuickSearchShortcut = (event: KeyboardEvent) =>
  // 自動入力は key の無い keydown を送ることがあるので、文字列の処理をしない
  (event.key === 'k' || event.key === 'K') &&
  (event.ctrlKey || event.metaKey) &&
  !event.shiftKey &&
  !event.altKey &&
  // 日本語の変換中の Ctrl+K は、カタカナへの変換などに使われる
  !event.isComposing;

export const hasOpenDialog = () =>
  !isNil(document.querySelector(OPEN_DIALOG_SELECTOR));
