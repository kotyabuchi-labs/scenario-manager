'use client';

import { useSyncExternalStore } from 'react';

import * as styles from './styles';

const subscribe = () => () => {};
const isApple = () => /Mac|iP(hone|ad|od)/.test(navigator.platform);
const isAppleOnServer = () => false;

/** クイック検索を開くキーを、使っている端末の書き方で示す。読み上げには、ボタンの aria-keyshortcuts で伝える。 */
export const ShortcutHint = () => {
  const usesCommand = useSyncExternalStore(subscribe, isApple, isAppleOnServer);
  return (
    <span className={styles.shortcutHint} aria-hidden="true">
      <kbd className={styles.shortcutKeycap}>
        {usesCommand ? '⌘K' : 'Ctrl K'}
      </kbd>
    </span>
  );
};
