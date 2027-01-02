import { isNil } from 'ramda';
import { z } from 'zod';

/** ログインが切れて保存できなかった入力を、ログインし直すまでブラウザーに残す（requirements-common-login-expired.md）。 */
const DRAFT_KEY_PREFIX = 'scenario-manager:form-draft:';
/** 入力していた画面。ログインが別のタブで終わり、戻り先が分からないときに使う */
export const DRAFT_RETURN_TO_KEY = 'scenario-manager:form-draft-return-to';
const DRAFT_LIFETIME_MS = 24 * 60 * 60 * 1000;

const storedDraftSchema = z.object({
  userId: z.string(),
  savedAt: z.number(),
  returnTo: z.string(),
  value: z.unknown(),
});

const draftKeys = () =>
  Object.keys(window.localStorage).filter((key) =>
    key.startsWith(DRAFT_KEY_PREFIX),
  );

/** 期限内の保存だけを読む。壊れていれば無いものとして扱う。 */
const readStoredDraft = (key: string) => {
  try {
    const stored = storedDraftSchema.safeParse(
      JSON.parse(window.localStorage.getItem(key) ?? 'null'),
    );
    if (!stored.success) return undefined;
    return Date.now() - stored.data.savedAt < DRAFT_LIFETIME_MS
      ? stored.data
      : undefined;
  } catch {
    return undefined;
  }
};

/** 入力を消し、戻り先を、残った入力のうちいちばん新しいものの画面にそろえる。 */
const removeKeys = (keys: string[]) => {
  for (const key of keys) window.localStorage.removeItem(key);
  const [latest] = draftKeys()
    .map((key) => readStoredDraft(key))
    .filter((draft) => !isNil(draft))
    .sort((a, b) => b.savedAt - a.savedAt);
  if (isNil(latest)) window.localStorage.removeItem(DRAFT_RETURN_TO_KEY);
  else window.localStorage.setItem(DRAFT_RETURN_TO_KEY, latest.returnTo);
};

/** 入力を残す。ブラウザーの設定や容量で保存できなければ false を返す。 */
export const saveFormDraft = (name: string, userId: string, value: unknown) => {
  try {
    const { pathname, search } = window.location;
    const returnTo = `${pathname}${search}`;
    window.localStorage.setItem(
      `${DRAFT_KEY_PREFIX}${name}`,
      JSON.stringify({ userId, savedAt: Date.now(), returnTo, value }),
    );
    window.localStorage.setItem(DRAFT_RETURN_TO_KEY, returnTo);
    return true;
  } catch {
    return false;
  }
};

/**
 * 本人が残した入力を取り出す。取り出したものは画面が持つので、ブラウザーからは消す。中身は使う側で検証する。
 * 残したあとにページを読み直していなければ、まだログインし直していないので渡さない。
 * ここで渡して消すと、このあとログインしたときに戻せない。
 */
export const takeFormDraft = (name: string, userId: string): unknown => {
  try {
    const key = `${DRAFT_KEY_PREFIX}${name}`;
    const stored = readStoredDraft(key);
    if (isNil(stored) || stored.userId !== userId) return undefined;
    if (stored.savedAt >= performance.timeOrigin) return undefined;
    removeKeys([key]);
    return stored.value;
  } catch {
    return undefined;
  }
};

export const removeFormDraft = (name: string) => {
  try {
    removeKeys([`${DRAFT_KEY_PREFIX}${name}`]);
  } catch {
    // 保存領域を使えないブラウザーには、消すものも無い
  }
};

/** 期限が過ぎたものと、いまログインしている人のものでないものを消す。 */
export const removeStaleFormDrafts = (userId: string | undefined) => {
  try {
    removeKeys(
      draftKeys().filter((key) => {
        const stored = readStoredDraft(key);
        return isNil(stored) || (!isNil(userId) && stored.userId !== userId);
      }),
    );
  } catch {
    // 保存領域を使えないブラウザーには、消すものも無い
  }
};

export const clearFormDrafts = () => {
  try {
    // 台帳の抽出が追える読み方にする。消すと後ろの番号が詰まるので、後ろから見る
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(DRAFT_KEY_PREFIX))
        window.localStorage.removeItem(key);
    }
    window.localStorage.removeItem(DRAFT_RETURN_TO_KEY);
  } catch {
    // 保存領域を使えないブラウザーには、消すものも無い
  }
};
