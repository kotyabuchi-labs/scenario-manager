import type { Page } from '@playwright/test';

/** 見比べる画面の状態1つ。screens/ の下に、まとまりごとのファイルで置く。 */
type ParityScreen = {
  /** 画像のファイル名になる（英小文字とハイフン） */
  name: string;
  path: string;
  /** 未ログインか、手元のデータの利用者（seed.ts の1人目）か */
  viewer: 'guest' | 'member';
  /** DB の入口を止めて、読み取りの失敗を撮る */
  isOutage?: boolean;
  /** 開いたあと、撮る前に行う操作（タブを替える、ダイアログを開くなど） */
  prepare?: (page: Page) => Promise<void>;
};

export type { ParityScreen };
