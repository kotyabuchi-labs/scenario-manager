import { atom } from 'jotai';

import type { LinkSection } from '@/lib/authFlow';
import type { LoginProvider } from '@/lib/loginProvider';

/** 連携の結果。アプリの外枠が受け取り、アプリ設定が表示とフォーカスに使う */
type LinkResult = {
  provider: LoginProvider;
  /** 「連携」を押した節 */
  section: LinkSection;
  status: 'linked' | 'conflict' | 'failed';
};

/** 結果を受け取る部品と、表示する部品が分かれているので共有する。届いていなければ null */
export const linkResultAtom = atom<LinkResult | null>(null);

/** 台帳の抽出器が操作を追えるよう、書き込み専用にする */
export const setLinkResultAtom = atom(
  null,
  (_get, set, result: LinkResult | null) => set(linkResultAtom, result),
);

export type { LinkResult };
