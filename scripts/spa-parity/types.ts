import type { Page } from '@playwright/test';
import type { VIEWERS } from './seeded';

/** 見比べる画面の状態1つ。screens/ の下に、まとまりごとのファイルで置く。 */
type ParityScreen = {
  /** 画像のファイル名になる（英小文字とハイフン） */
  name: string;
  path: string;
  /** 撮るときに出ているはずの文言。別の画面を撮って一致とするのを防ぐ */
  shows: string;
  /** 200 以外で応答する画面（見つからない画面など） */
  status?: number;
  /** 見る人。ログインした人のデータは seed.ts が入れる */
  viewer: 'guest' | keyof typeof VIEWERS;
  /**
   * failed は、DB の読み書きがすべて失敗する間に撮る。
   * loading は、path を開いてから DB の応答を止め、prepare でほかの画面へ移った直後を撮る。
   */
  state?: 'failed' | 'loading';
  /** 開いたあと、撮る前に行う操作（タブを替える、ダイアログを開くなど） */
  prepare?: (page: Page) => Promise<void>;
};

export type { ParityScreen };
