import { isNil } from 'ramda';

/**
 * R2 に写した Discord のアイコンの、URL とキーの規則。
 * 表示の部品からも読むため、R2 や Cloudflare の読み込みを持たない。
 */

export const AVATAR_KEY_PREFIX = 'avatars/';
/** アプリで画像を返す経路（R2 のキーの `avatars/` をこの前に置き換える） */
export const AVATAR_PATH_PREFIX = '/api/avatars/';

export const AVATAR_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
} as const;

export type AvatarContentType = keyof typeof AVATAR_EXTENSIONS;

/** Discord のアイコンのハッシュ（動くアイコンは `a_` が付く） */
const DISCORD_AVATAR_URL_PATTERN =
  /^https:\/\/cdn\.discordapp\.com\/avatars\/\d+\/((?:a_)?[0-9a-f]{32})\.\w+(?:\?.*)?$/;
/** `avatars/<user_id>/<ハッシュ>.<拡張子>` */
const AVATAR_KEY_PATTERN =
  /^avatars\/[0-9A-HJKMNP-TV-Z]{26}\/(?:a_)?[0-9a-f]{32}\.(?:png|jpg|webp|gif)$/;

export const isAvatarContentType = (type: string): type is AvatarContentType =>
  type in AVATAR_EXTENSIONS;

/** Discord のアイコンの URL からハッシュを取り出す。既定のアイコンなどハッシュが無い URL は null。 */
export const getDiscordAvatarHash = (url: string): string | null =>
  DISCORD_AVATAR_URL_PATTERN.exec(url)?.[1] ?? null;

/** R2 のキーが、写したアイコンのキーの形式かを確かめる。 */
export const isAvatarKey = (key: string): boolean =>
  AVATAR_KEY_PATTERN.test(key);

/** `users.image` の値が写したアイコンなら、その R2 のキーを返す。 */
export const toAvatarKey = (image: string): string | null => {
  if (!image.startsWith(AVATAR_PATH_PREFIX)) return null;
  const key = `${AVATAR_KEY_PREFIX}${image.slice(AVATAR_PATH_PREFIX.length)}`;
  return isAvatarKey(key) ? key : null;
};

export const toAvatarPath = (key: string): string =>
  `${AVATAR_PATH_PREFIX}${key.slice(AVATAR_KEY_PREFIX.length)}`;

/** 画像の値が、アプリの経路から返す写したアイコンか */
export const isAvatarPath = (image: string): boolean =>
  !isNil(toAvatarKey(image));

/** このユーザーのアイコンのキーか（`users.image` は本人が書き換えられるため、消す前に確かめる） */
export const isOwnAvatarKey = (key: string, userId: string): boolean =>
  key.startsWith(`${AVATAR_KEY_PREFIX}${userId}/`);
