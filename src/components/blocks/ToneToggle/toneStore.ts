import { DEFAULT_TONE, TONES, type ToneName } from '@/styles/tokens/tone';

/**
 * 画面の配色（トーン）の保存と読み出し
 *
 * 選んだ配色は localStorage に保存し、`<html data-panda-theme>` に反映する。
 * 既定の配色は属性を付けない（`:root` のトークンがそのまま使われる）。
 */

/** localStorage のキー */
export const TONE_STORAGE_KEY = 'tone';

const TONE_CHANGE_EVENT = 'tonechange';

const isToneName = (value: unknown): value is ToneName =>
  typeof value === 'string' && Object.hasOwn(TONES, value);

/** いま画面に当たっている配色 */
export const getTone = (): ToneName => {
  const current = document.documentElement.dataset.pandaTheme;
  return isToneName(current) ? current : DEFAULT_TONE;
};

/** サーバー描画時の配色（保存値は読めないので既定） */
export const getServerTone = (): ToneName => DEFAULT_TONE;

/** 配色を切り替えて保存する */
export const setTone = (tone: ToneName) => {
  const root = document.documentElement;
  if (tone === DEFAULT_TONE) {
    delete root.dataset.pandaTheme;
  } else {
    root.dataset.pandaTheme = tone;
  }
  try {
    localStorage.setItem(TONE_STORAGE_KEY, tone);
  } catch {
    // 保存できない環境（プライベートモード等）では、このページの間だけ切り替える
  }
  window.dispatchEvent(new Event(TONE_CHANGE_EVENT));
};

/** 配色の変更を購読する（useSyncExternalStore 用） */
export const subscribeTone = (onChange: () => void) => {
  window.addEventListener(TONE_CHANGE_EVENT, onChange);
  return () => window.removeEventListener(TONE_CHANGE_EVENT, onChange);
};

/**
 * ページの描画前に保存済みの配色を当てるスクリプト（root layout の <head> で実行）
 *
 * React の読み込みを待つと、一瞬既定の配色で表示されてから切り替わるため、文字列のスクリプトにしている。
 */
export const toneInitScript = `try{var t=localStorage.getItem(${JSON.stringify(
  TONE_STORAGE_KEY,
)});if(${JSON.stringify(
  Object.keys(TONES).filter((name) => name !== DEFAULT_TONE),
)}.indexOf(t)>-1)document.documentElement.dataset.pandaTheme=t}catch(e){}`;
