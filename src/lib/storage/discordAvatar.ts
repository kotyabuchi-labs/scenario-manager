import { isNil } from 'ramda';

import {
  AVATAR_KEY_PREFIX,
  getDiscordAvatarHash,
  isAvatarContentType,
  isAvatarKey,
  isOwnAvatarKey,
  toAvatarKey,
  toAvatarPath,
} from './discordAvatarRules';
import { IMAGE_EXTENSIONS } from './imageType';
import { getScenarioImageBucket } from './scenarioImageBucket';

import { getAppLogger } from '@/lib/logger';
import { err, ok, type Result } from '@/types/result';

/**
 * Discord のアイコンを R2 に写して配信する。
 *
 * Discord の画像の URL はアイコンを変えると使えなくなるため、写したものを表示に使う。
 * 写した先の名前にアイコンのハッシュを入れ、`users.image` の値だけで
 * 「今の Discord のアイコンと同じか」を見分けられるようにしている。
 */

const logger = getAppLogger(['app', 'auth']);

const FETCH_TIMEOUT_MS = 5000;
const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
/**
 * Discord に縮小させて取り寄せる大きさ。表示はいちばん大きくて 100px なので、
 * 高密度の画面でも足りる 256px にする（画像の最適化を通さず、そのまま配信するため）
 */
const AVATAR_FETCH_SIZE = '256';

const toError = (error: unknown, message: string): Error =>
  error instanceof Error ? error : new Error(message);

/** すでにこのハッシュのアイコンを写してあるか */
const isSameAvatar = (
  currentImage: string | null,
  userId: string,
  hash: string,
): boolean => {
  if (isNil(currentImage)) return false;
  const key = toAvatarKey(currentImage);
  return (
    !isNil(key) && key.startsWith(`${AVATAR_KEY_PREFIX}${userId}/${hash}.`)
  );
};

const copyToBucket = async (
  discordAvatarUrl: string,
  userId: string,
  hash: string,
): Promise<string> => {
  const url = new URL(discordAvatarUrl);
  url.searchParams.set('size', AVATAR_FETCH_SIZE);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `Discord のアイコンを取得できませんでした: ${response.status}`,
    );
  }
  const contentType = response.headers.get('content-type')?.split(';')[0] ?? '';
  if (!isAvatarContentType(contentType)) {
    throw new Error(`Discord のアイコンの形式が想定と違います: ${contentType}`);
  }
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_AVATAR_SIZE) {
    throw new Error('Discord のアイコンが大きすぎます');
  }

  const key = `${AVATAR_KEY_PREFIX}${userId}/${hash}.${IMAGE_EXTENSIONS[contentType]}`;
  await getScenarioImageBucket().put(key, body, {
    httpMetadata: { contentType },
  });
  return key;
};

type SyncDiscordAvatarInput = {
  userId: string;
  /** 連携している Discord の identity の画像（Discord でログインのたびに Discord から取り直される） */
  discordAvatarUrl: string | null;
  /** いまの `users.image`（新規登録では null） */
  currentImage: string | null;
};

/**
 * `users.image` に入れるべき値を返す。アイコンが変わっていれば R2 に写す。
 * Discord の URL にはアカウント ID が入り、画像は誰でも読めるため、URL のままでは返さない。
 *
 * - 写してあるアイコンと同じなら、いまの値をそのまま返す（Discord には問い合わせない）
 * - ハッシュの無い URL（既定のアイコン）は、画像なしにして代わりの表示に任せる
 * - 開発環境では R2 が手元の仮のものになり、共有の DB に入れると本番で表示できないため写さず、いまの値のままにする
 */
export const syncDiscordAvatar = async ({
  userId,
  discordAvatarUrl,
  currentImage,
}: SyncDiscordAvatarInput): Promise<Result<string | null>> => {
  if (isNil(discordAvatarUrl)) return ok(currentImage);

  const hash = getDiscordAvatarHash(discordAvatarUrl);
  if (isNil(hash)) return ok(null);
  if (isSameAvatar(currentImage, userId, hash)) return ok(currentImage);
  if (process.env.NODE_ENV === 'development') return ok(currentImage);

  try {
    const key = await copyToBucket(discordAvatarUrl, userId, hash);
    return ok(toAvatarPath(key));
  } catch (error) {
    logger.error`Discord のアイコンを R2 に写せませんでした: ${error}`;
    return err(toError(error, 'Discord のアイコンを写せませんでした'));
  }
};

/**
 * このユーザーが前に写したアイコンを R2 から消す。
 * 写したものでない値や、ほかの人のアイコンの経路（本人が `users.image` に入れられる）は消さない。
 */
export const deleteAvatar = async (
  image: string,
  userId: string,
): Promise<Result<void>> => {
  const key = toAvatarKey(image);
  if (isNil(key) || !isOwnAvatarKey(key, userId)) return ok(undefined);
  try {
    await getScenarioImageBucket().delete(key);
    return ok(undefined);
  } catch (error) {
    logger.error`前のアイコンを R2 から消せませんでした: ${error}`;
    return err(toError(error, '前のアイコンを消せませんでした'));
  }
};

/** このユーザーのアイコンを、前に消し損ねたものも含めて R2 からすべて消す。 */
export const deleteAllAvatars = async (
  userId: string,
): Promise<Result<void>> => {
  try {
    const bucket = getScenarioImageBucket();
    const { objects } = await bucket.list({
      prefix: `${AVATAR_KEY_PREFIX}${userId}/`,
    });
    if (objects.length > 0) await bucket.delete(objects.map(({ key }) => key));
    return ok(undefined);
  } catch (error) {
    return err(toError(error, 'アイコンを消せませんでした'));
  }
};

/** 写したアイコンを R2 から取り出す。 */
export const getAvatar = async (
  key: string,
): Promise<Result<R2ObjectBody | null>> => {
  if (!isAvatarKey(key)) {
    return err(new Error('アイコンのキーが不正です'));
  }
  try {
    return ok(await getScenarioImageBucket().get(key));
  } catch (error) {
    logger.error`アイコンを R2 から取り出せませんでした: ${error}`;
    return err(toError(error, 'アイコンを取り出せませんでした'));
  }
};
